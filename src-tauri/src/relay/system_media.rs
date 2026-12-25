// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
//! Converts iPhone photos, videos and voice notes with what macOS brings, so a
//! Mac needs no FFmpeg for them. Only the pixels and the sound reach the
//! result. The place, the device, the capture time and all else that lies
//! beside them stay behind.
use super::media_preparation::{fit_pixels, io_error, PreparationError, MAX_VIDEO};
use block2::RcBlock;
use objc2::{
    rc::{autoreleasepool, Retained},
    runtime::AnyObject,
};
use objc2_av_foundation::{
    AVAssetExportPreset3840x2160, AVAssetExportSession, AVAssetExportSessionStatus,
    AVAssetReferenceRestrictions, AVAssetTrack, AVFileTypeMPEG4, AVMediaTypeAudio,
    AVMediaTypeVideo, AVMutableComposition, AVMutableVideoComposition, AVURLAsset,
    AVURLAssetReferenceRestrictionsKey, AVVideoColorPrimaries_ITU_R_709_2,
    AVVideoTransferFunction_ITU_R_709_2, AVVideoYCbCrMatrix_ITU_R_709_2,
};
use objc2_core_foundation::{CGAffineTransform, CGPoint, CGRect, CGSize};
use objc2_core_graphics::{kCGColorSpaceSRGB, CGColorSpace};
use objc2_core_image::{kCIFormatRGBA8, kCIImageApplyOrientationProperty, CIContext, CIImage};
use objc2_core_media::CMTime;
use objc2_foundation::{NSArray, NSDictionary, NSNumber, NSString, NSURL};
use std::{
    fs::File,
    io::{self, Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    ptr::NonNull,
    sync::mpsc,
    time::Duration,
};
use tokio::sync::oneshot;

/// As long as FFmpeg may take.
const DEADLINE: Duration = Duration::from_secs(600);
/// The relay's largest picture, in either orientation.
const LONG_EDGE: f64 = 3840.0;
const SHORT_EDGE: f64 = 2160.0;
/// One black 16x16 frame, since the relay takes sound only beside a picture:
/// `ffmpeg -f lavfi -i color=c=black:s=16x16:r=1 -t 1 -c:v libx264 -pix_fmt yuv420p`.
const VOICE_PICTURE: &[u8] = include_bytes!("voice-picture.mp4");

/// The converted file, or None when macOS cannot read this kind of file.
pub(super) async fn prepare(
    source: &Path,
    directory: &Path,
    mode: &str,
    cancelled: &mut oneshot::Receiver<()>,
) -> Result<Option<PathBuf>, PreparationError> {
    let (image, voice) = match mode {
        "image:mov" => (true, false),
        "video:mov" => (false, false),
        "voice:wav" => (false, true),
        _ => return Ok(None),
    };
    let (source, folder) = (source.to_owned(), directory.to_owned());
    // Dropping `running`, also with this future, stops the export.
    let (running, stop) = mpsc::channel::<()>();
    let mut work = tokio::task::spawn_blocking(move || {
        if image {
            photo(&source, &folder.join("prepared.jpg")).map(Some)
        } else {
            video(&source, voice, &folder, &stop)
        }
    });
    let early = tokio::select! {
        done = &mut work => return done.unwrap_or(Err(PreparationError::Io)),
        _ = &mut *cancelled => PreparationError::Cancelled,
        _ = tokio::time::sleep(DEADLINE) => PreparationError::Video,
    };
    drop(running);
    // The folder is removed next, so let the converter leave it first.
    let _ = work.await;
    Err(early)
}

fn file_url(path: &Path) -> Retained<NSURL> {
    NSURL::fileURLWithPath(&NSString::from_str(&path.to_string_lossy()))
}

/// Draws the photo upright into sRGB and encodes only those pixels as JPEG.
fn photo(source: &Path, output: &Path) -> Result<PathBuf, PreparationError> {
    let mut file = File::open(source).map_err(io_error)?;
    // macOS paints the missing part of a cut-off photo black and reports nothing.
    if cut_off(&mut file).map_err(|_| PreparationError::Image)? {
        return Err(PreparationError::Image);
    }
    let (pixels, width, height) = autoreleasepool(|_| {
        // SAFETY: constants and plain Core Image calls with the types they document.
        let options = NSDictionary::<_, AnyObject>::from_slices(
            &[unsafe { kCIImageApplyOrientationProperty }],
            &[&NSNumber::new_bool(true)],
        );
        let image =
            unsafe { CIImage::imageWithContentsOfURL_options(&file_url(source), Some(&options)) }?;
        let extent = unsafe { image.extent() }.size;
        let full = (extent.width.round() as u32, extent.height.round() as u32);
        let (width, height) = fit_pixels(full.0, full.1).unwrap_or(full);
        let image = if (width, height) == full {
            image
        } else {
            let scale = |to: u32, from: u32| f64::from(to) / f64::from(from);
            let shrink = CGAffineTransform {
                a: scale(width, full.0),
                b: 0.0,
                c: 0.0,
                d: scale(height, full.1),
                tx: 0.0,
                ty: 0.0,
            };
            // SAFETY: as above. Clamped, so that the edge does not fade.
            unsafe {
                image
                    .imageByClampingToExtent()
                    .imageByApplyingTransform_highQualityDownsample(shrink, true)
            }
        };
        let row = width as usize * 4;
        let mut pixels = vec![0u8; row * height as usize];
        let bounds = CGRect::new(
            CGPoint::new(0.0, 0.0),
            CGSize::new(f64::from(width), f64::from(height)),
        );
        // SAFETY: a constant, and a buffer of exactly `height` rows of `row` bytes.
        unsafe {
            let space = CGColorSpace::with_name(Some(kCGColorSpaceSRGB))?;
            CIContext::new().render_toBitmap_rowBytes_bounds_format_colorSpace(
                &image,
                NonNull::new(pixels.as_mut_ptr().cast())?,
                row as isize,
                bounds,
                kCIFormatRGBA8,
                Some(&space),
            );
        }
        Some((pixels, width, height))
    })
    .ok_or(PreparationError::Image)?;
    let rgb: Vec<u8> = pixels
        .as_chunks::<4>()
        .0
        .iter()
        .flat_map(|&[red, green, blue, _]| [red, green, blue])
        .collect();
    let mut file = io::BufWriter::new(File::create(output).map_err(io_error)?);
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut file, 92)
        .encode(&rgb, width, height, image::ExtendedColorType::Rgb8)
        .map_err(|_| PreparationError::Image)?;
    file.flush().map_err(io_error)?;
    Ok(output.to_owned())
}

/// Exports the first picture and sound track as an H.264 and AAC MP4 with its
/// index in front. The exporter turns the frames upright and maps HDR to SDR.
fn video(
    source: &Path,
    voice: bool,
    directory: &Path,
    stop: &mpsc::Receiver<()>,
) -> Result<Option<PathBuf>, PreparationError> {
    // AVFoundation tells a file by its name.
    let named = directory.join(if voice { "source.wav" } else { "source.mov" });
    std::fs::hard_link(source, &named).map_err(io_error)?;
    let still = directory.join("picture.mp4");
    if voice {
        std::fs::write(&still, VOICE_PICTURE).map_err(io_error)?;
    }
    let output = directory.join("prepared.mp4");
    let exported = autoreleasepool(|_| export(&named, voice.then_some(&still), &output, stop))?;
    if !exported {
        return Ok(None);
    }
    File::options()
        .read(true)
        .write(true)
        .open(&output)
        .and_then(|mut file| blank_extras(&mut file))
        .map_err(io_error)?;
    Ok(Some(output))
}

/// Joins the sound with the movie's own picture or, for a voice note, with a
/// still one. False when macOS has no decoder for the picture or the sound.
#[allow(
    deprecated,
    reason = "the replacements only add callbacks this thread would wait for"
)]
fn export(
    source: &Path,
    still: Option<&PathBuf>,
    output: &Path,
    stop: &mpsc::Receiver<()>,
) -> Result<bool, PreparationError> {
    const FAILED: PreparationError = PreparationError::Video;
    // SAFETY: AVFoundation constants and calls with the types they document. Every
    // object stays on this thread; the completion block owns only a channel sender.
    unsafe {
        // A movie may point at other files. Never read those.
        let options = NSDictionary::<_, AnyObject>::from_slices(
            &[AVURLAssetReferenceRestrictionsKey],
            &[&NSNumber::new_usize(
                AVAssetReferenceRestrictions::ForbidAll.0,
            )],
        );
        let open =
            |path: &Path| AVURLAsset::URLAssetWithURL_options(&file_url(path), Some(&options));
        let asset = open(source);
        let shown = still.map_or_else(|| asset.clone(), |path| open(path));
        let picture = shown
            .tracksWithMediaType(AVMediaTypeVideo.ok_or(FAILED)?)
            .firstObject()
            .ok_or(FAILED)?;
        let sounds = asset.tracksWithMediaType(AVMediaTypeAudio.ok_or(FAILED)?);
        if still.is_some() && sounds.is_empty() {
            return Err(FAILED);
        }
        // A newer iPhone writes a second, spatial sound track beside the stereo one.
        let sound = sounds.iter().find(|track| track.isDecodable());
        if !picture.isDecodable() || (sound.is_none() && !sounds.is_empty()) {
            return Ok(false);
        }
        // A fresh movie of these two tracks has none of the original's metadata.
        let movie = AVMutableComposition::composition();
        let add = |track: &AVAssetTrack| {
            let range = track.timeRange();
            let copy = movie
                .addMutableTrackWithMediaType_preferredTrackID(&track.mediaType(), 0)
                .ok_or(FAILED)?;
            copy.insertTimeRange_ofTrack_atTime_error(range, track, range.start)
                .map_err(|_| FAILED)?;
            Ok(copy)
        };
        let (turn, size) =
            upright(picture.naturalSize(), picture.preferredTransform()).ok_or(FAILED)?;
        let frames = add(&picture)?;
        frames.setPreferredTransform(turn);
        if let Some(sound) = &sound {
            let length = add(sound)?.timeRange().duration;
            if still.is_some() {
                frames.scaleTimeRange_toDuration(frames.timeRange(), length);
            }
        }
        let session = AVAssetExportSession::exportSessionWithAsset_presetName(
            &movie,
            AVAssetExportPreset3840x2160,
        )
        .ok_or(FAILED)?;
        session.setOutputURL(Some(&file_url(output)));
        session.setOutputFileType(AVFileTypeMPEG4);
        session.setShouldOptimizeForNetworkUse(true);
        session.setMetadata(Some(&NSArray::new()));
        // The exporter lowers the bitrate to stay near this size and may pass it a little.
        session.setFileLengthLimit((MAX_VIDEO / 10 * 9) as i64);
        // Drawing every frame anew leaves behind what a camera hid in its video
        // stream, which the exporter otherwise copies when it fits as it is.
        let drawing = AVMutableVideoComposition::videoCompositionWithPropertiesOfAsset(&movie);
        drawing.setRenderSize(size);
        drawing.setColorPrimaries(AVVideoColorPrimaries_ITU_R_709_2);
        drawing.setColorTransferFunction(AVVideoTransferFunction_ITU_R_709_2);
        drawing.setColorYCbCrMatrix(AVVideoYCbCrMatrix_ITU_R_709_2);
        // Slow motion and 4K at 60 frames are more than many H.264 players take.
        let rate = if still.is_some() {
            1
        } else if size.width.max(size.height) > 1920.0 {
            30
        } else {
            60
        };
        let shortest = CMTime::new(1, rate);
        if drawing.frameDuration().seconds() < shortest.seconds() {
            drawing.setSourceTrackIDForFrameTiming(0);
            drawing.setFrameDuration(shortest);
        }
        session.setVideoComposition(Some(&drawing));
        let (done, finished) = mpsc::channel();
        session.exportAsynchronouslyWithCompletionHandler(&RcBlock::new(move || {
            let _ = done.send(());
        }));
        let mut running = true;
        while finished.recv_timeout(Duration::from_millis(100))
            == Err(mpsc::RecvTimeoutError::Timeout)
        {
            if running && stop.try_recv() == Err(mpsc::TryRecvError::Disconnected) {
                running = false;
                session.cancelExport();
            }
        }
        if session.status() == AVAssetExportSessionStatus::Completed {
            Ok(true)
        } else {
            Err(FAILED)
        }
    }
}

/// The turn and the even frame size that show a picture upright, scaled down
/// to what the relay takes; none for a picture without an area, for which
/// AVFoundation would end the app.
fn upright(size: CGSize, turn: CGAffineTransform) -> Option<(CGAffineTransform, CGSize)> {
    let CGAffineTransform { a, b, c, d, .. } = turn;
    let span = |x: f64, y: f64| (x.min(0.0) + y.min(0.0), x.abs() + y.abs());
    let (left, width) = span(a * size.width, c * size.height);
    let (top, height) = span(b * size.width, d * size.height);
    let scale = (LONG_EDGE / width.max(height))
        .min(SHORT_EDGE / width.min(height))
        .min(1.0);
    let even = |edge: f64| (edge * scale / 2.0).round() * 2.0;
    let turn = CGAffineTransform {
        a: a * scale,
        b: b * scale,
        c: c * scale,
        d: d * scale,
        tx: -left * scale,
        ty: -top * scale,
    };
    let size = CGSize::new(even(width), even(height));
    (size.width >= 2.0 && size.height >= 2.0).then_some((turn, size))
}

/// One box of an MP4 or HEIC file: its kind, header length and full length.
fn read_box(file: &mut File, at: u64, end: u64) -> io::Result<([u8; 4], u64, u64)> {
    let mut head = [0; 8];
    file.seek(SeekFrom::Start(at))?;
    file.read_exact(&mut head)?;
    let [a, b, c, d, kind @ ..] = head;
    let (header, size) = match u32::from_be_bytes([a, b, c, d]) {
        0 => (8, end - at),
        1 => {
            let mut long = [0; 8];
            file.read_exact(&mut long)?;
            (16, u64::from_be_bytes(long))
        }
        size => (8, u64::from(size)),
    };
    if size < header || size > end - at {
        return Err(io::ErrorKind::UnexpectedEof.into());
    }
    Ok((kind, header, size))
}

/// Whether an HEIC file ends before its last box does.
fn cut_off(file: &mut File) -> io::Result<bool> {
    let end = file.metadata()?.len();
    let mut at = 0;
    while at < end {
        match read_box(file, at, end) {
            // Another picture format under an HEIC name.
            Ok((kind, ..)) if at == 0 && kind != *b"ftyp" => return Ok(false),
            Ok((_, _, size)) => at += size,
            Err(error) if error.kind() == io::ErrorKind::UnexpectedEof => return Ok(at > 0),
            Err(error) => return Err(error),
        }
    }
    Ok(false)
}

const CONTAINERS: [&[u8; 4]; 7] = [
    b"moov", b"trak", b"edts", b"mdia", b"minf", b"dinf", b"stbl",
];
/// Boxes that open with a creation and a modification time.
const TIMED: [&[u8; 4]; 3] = [b"mvhd", b"tkhd", b"mdhd"];
/// What playing needs besides. The relay refuses a file with any other box
/// (block/buzz validate_mp4_metadata_free).
const NEEDED: [&[u8; 4]; 19] = [
    b"ftyp", b"mdat", b"hdlr", b"vmhd", b"smhd", b"dref", b"stsd", b"stts", b"stss", b"ctts",
    b"stsc", b"stsz", b"stco", b"co64", b"sgpd", b"sbgp", b"sdtp", b"elst", b"url ",
];

/// Overwrites the times and every other box with zeros, in place, so that the
/// index keeps pointing at the right bytes. Some exports add a capture date.
fn blank_extras(file: &mut File) -> io::Result<()> {
    fn walk(file: &mut File, mut at: u64, end: u64) -> io::Result<()> {
        while at < end {
            let (kind, header, size) = read_box(file, at, end)?;
            let body = at + header;
            if CONTAINERS.contains(&&kind) {
                walk(file, body, at + size)?;
            } else if TIMED.contains(&&kind) {
                let mut version = [0; 4];
                file.seek(SeekFrom::Start(body))?;
                file.read_exact(&mut version)?;
                // The file position now is at the two times, of 4 or 8 bytes each.
                file.write_all(if version[0] == 1 { &[0; 16] } else { &[0; 8] })?;
            } else if !NEEDED.contains(&&kind) {
                file.seek(SeekFrom::Start(at + 4))?;
                file.write_all(b"free")?;
                file.seek(SeekFrom::Start(body))?;
                io::copy(&mut io::repeat(0).take(size - header), file)?;
            }
            at += size;
        }
        Ok(())
    }
    let end = file.metadata()?.len();
    walk(file, 0, end)
}

#[cfg(test)]
mod tests {
    use super::super::{
        media_preparation::{prepare_file, CONVERSIONS},
        upload_spool::private_tempdir_in,
    };
    use super::*;

    const PHOTO: &[u8] = include_bytes!("../../../tests/fixtures/media/apple/iphone.heic");
    const MOVIE: &[u8] = include_bytes!("../../../tests/fixtures/media/apple/iphone.mov");
    /// What the two fixtures say about the made-up person who took them.
    const PRIVATE: [&str; 7] = [
        "+37.5665",
        "iPhone",
        "Private Person",
        "SERIAL-1234",
        "LIVE-PHOTO-ID-1234",
        "2026:12:01",
        "2026-12-01",
    ];

    fn contains(bytes: &[u8], text: &[u8]) -> bool {
        bytes.windows(text.len()).any(|window| window == text)
    }

    fn position(bytes: &[u8], text: &[u8]) -> usize {
        let found = bytes.windows(text.len()).position(|window| window == text);
        found.unwrap_or_else(|| panic!("no {}", String::from_utf8_lossy(text)))
    }

    fn near(pixel: [u8; 3], expected: [u8; 3]) -> bool {
        (0..3).all(|i| pixel[i].abs_diff(expected[i]) <= 4)
    }

    /// Prepares an attachment as an upload does, on a Mac with or without FFmpeg.
    async fn attach(bytes: &[u8], mode: &str) -> Result<(Vec<u8>, &'static str), PreparationError> {
        let _guard = CONVERSIONS.lock().await;
        let directory = private_tempdir_in(&std::env::temp_dir()).unwrap();
        let source = directory.path().join("source");
        std::fs::write(&source, bytes).unwrap();
        let (_sender, mut cancelled) = oneshot::channel();
        let (output, kind) =
            prepare_file(&source, bytes.len(), directory.path(), mode, &mut cancelled).await?;
        assert_eq!(std::fs::read(&source).unwrap(), bytes, "original changed");
        Ok((std::fs::read(output).unwrap(), kind))
    }

    #[tokio::test]
    async fn iphone_photo_becomes_an_upright_jpeg_without_private_data() {
        let (jpeg, kind) = attach(PHOTO, "image:mov").await.unwrap();
        assert_eq!(kind, "image/jpeg");
        for text in PRIVATE {
            assert!(!contains(&jpeg, text.as_bytes()), "{text} was sent");
        }
        for block in [&b"Exif"[..], b"http://ns.adobe.com", b"ICC_PROFILE"] {
            assert!(!contains(&jpeg, block));
        }
        let picture = image::load_from_memory(&jpeg).unwrap().to_rgb8();
        // Stored as 640x480 Display P3, turned by EXIF: the greenish left half is on top.
        assert_eq!(picture.dimensions(), (480, 640));
        for (y, expected) in [(160, [113, 180, 58]), (560, [221, 65, 55])] {
            let pixel = picture.get_pixel(240, y).0;
            assert!(near(pixel, expected), "{pixel:?}");
        }
    }

    #[tokio::test]
    async fn photo_over_the_relay_pixel_limit_is_scaled() {
        let bytes = include_bytes!("../../../tests/fixtures/media/large.heic");
        let (jpeg, _) = attach(bytes, "image:mov").await.unwrap();
        let picture = image::load_from_memory(&jpeg).unwrap().to_rgb8();
        assert_eq!(picture.dimensions(), (5477, 4564));
        // The last pixel must not fade into the empty space beside the photo.
        assert!(near(picture.get_pixel(5476, 4563).0, [50, 102, 152]));
    }

    #[tokio::test]
    async fn iphone_video_becomes_an_upright_mp4_without_private_data() {
        for text in &PRIVATE[..2] {
            assert!(contains(MOVIE, text.as_bytes()));
        }
        let (mp4, kind) = attach(MOVIE, "video:mov").await.unwrap();
        assert_eq!(kind, "video/mp4");
        for text in PRIVATE {
            assert!(!contains(&mp4, text.as_bytes()), "{text} was sent");
        }
        assert!(position(&mp4, b"moov") < position(&mp4, b"mdat"));
        // One H.264 picture of 640x360 turned upright, and one of the two AAC tracks.
        let frame = position(&mp4, b"avc1") + 28;
        assert_eq!(
            mp4[frame..frame + 4],
            [360u16.to_be_bytes(), 640u16.to_be_bytes()].concat()
        );
        assert_eq!(mp4.windows(4).filter(|kind| kind == b"trak").count(), 2);
        assert!(contains(&mp4, b"mp4a"));
        for kind in TIMED {
            assert_eq!(
                mp4[position(&mp4, kind) + 4..][..12],
                [0, 0, 0, u8::from(kind == b"tkhd"), 0, 0, 0, 0, 0, 0, 0, 0]
            );
        }
    }

    #[tokio::test]
    async fn voice_note_becomes_an_mp4_as_long_as_its_sound() {
        // What the recorder writes: 16-bit mono PCM behind a 44-byte header.
        let (rate, seconds) = (24_000u32, 3u32);
        let length = rate * 2 * seconds;
        let mut wav = Vec::new();
        for field in [
            &b"RIFF"[..],
            &(length + 36).to_le_bytes(),
            b"WAVEfmt ",
            &16u32.to_le_bytes(),
            &[1, 0, 1, 0],
            &rate.to_le_bytes(),
            &(rate * 2).to_le_bytes(),
            &[2, 0, 16, 0],
            b"data",
            &length.to_le_bytes(),
        ] {
            wav.extend_from_slice(field);
        }
        assert_eq!(wav.len(), 44);
        let tone = |i: u32| ((f64::from(i) * 0.06).sin() * 9000.0) as i16;
        wav.extend((0..rate * seconds).flat_map(|i| tone(i).to_le_bytes()));
        let (mp4, kind) = attach(&wav, "voice:wav").await.unwrap();
        assert_eq!(kind, "video/mp4");
        // The relay takes sound only in a movie with one H.264 and one AAC track.
        assert!(position(&mp4, b"moov") < position(&mp4, b"mdat"));
        assert!(contains(&mp4, b"avc1") && contains(&mp4, b"mp4a"));
        let word = |at: usize| u32::from_be_bytes(mp4[at..at + 4].try_into().unwrap());
        let times = position(&mp4, b"mvhd") + 16;
        let lasts = f64::from(word(times + 4)) / f64::from(word(times));
        assert!((lasts - f64::from(seconds)).abs() < 0.1, "{lasts} s");
        // A header without sound behind it, and no sound file at all.
        for damaged in [&wav[..44], b"RIFF    WAVE"] {
            assert_eq!(
                attach(damaged, "voice:wav").await,
                Err(PreparationError::Video)
            );
        }
    }

    #[tokio::test]
    async fn place_hidden_in_the_video_stream_is_not_sent() {
        let movie = include_bytes!("../../../tests/fixtures/media/apple/telemetry.mp4");
        assert!(contains(movie, b"+37.5665"));
        let (mp4, _) = attach(movie, "video:mov").await.unwrap();
        assert!(!contains(&mp4, b"+37.5665"));
    }

    #[tokio::test]
    async fn damaged_files_are_refused_without_asking_for_ffmpeg() {
        let half = |bytes: &'static [u8]| &bytes[..bytes.len() / 2];
        assert_eq!(
            attach(half(PHOTO), "image:mov").await,
            Err(PreparationError::Image)
        );
        assert_eq!(
            attach(b"no photo", "image:mov").await,
            Err(PreparationError::Image)
        );
        assert_eq!(
            attach(half(MOVIE), "video:mov").await,
            Err(PreparationError::Video)
        );
    }

    #[tokio::test]
    async fn unknown_codec_is_left_to_ffmpeg() {
        let bytes = include_bytes!("../../../tests/fixtures/media/apple/unknown-codec.mov");
        let directory = tempfile::tempdir().unwrap();
        let source = directory.path().join("source");
        std::fs::write(&source, bytes).unwrap();
        let (_sender, mut cancelled) = oneshot::channel();
        let result = prepare(&source, directory.path(), "video:mov", &mut cancelled).await;
        assert_eq!(result, Ok(None));
    }

    #[tokio::test]
    async fn cancelled_conversion_ends_and_leaves_no_file() {
        let directory = private_tempdir_in(&std::env::temp_dir()).unwrap();
        let folder = directory.path().to_owned();
        let source = folder.join("source");
        std::fs::write(&source, MOVIE).unwrap();
        let (sender, mut cancelled) = oneshot::channel();
        sender.send(()).unwrap();
        let result = prepare(&source, &folder, "video:mov", &mut cancelled).await;
        assert_eq!(result, Err(PreparationError::Cancelled));
        directory.close().unwrap();
        assert!(!folder.exists());
    }

    #[test]
    fn oversized_screen_recording_fits_the_relay_frame() {
        let turned = |a, b, c, d| CGAffineTransform {
            a,
            b,
            c,
            d,
            tx: 0.0,
            ty: 0.0,
        };
        let straight = turned(1.0, 0.0, 0.0, 1.0);
        let on_side = turned(0.0, 1.0, -1.0, 0.0);
        for (width, height, turn, expected) in [
            (3840.0, 2160.0, straight, (3840.0, 2160.0)),
            (3840.0, 2160.0, on_side, (2160.0, 3840.0)),
            (3456.0, 2234.0, straight, (3342.0, 2160.0)),
            (3456.0, 2234.0, on_side, (2160.0, 3342.0)),
        ] {
            let (_, size) = upright(CGSize::new(width, height), turn).unwrap();
            assert_eq!((size.width, size.height), expected);
        }
    }

    #[test]
    fn picture_without_an_area_is_refused() {
        let turned = |a, d| CGAffineTransform {
            a,
            b: 0.0,
            c: 0.0,
            d,
            tx: 0.0,
            ty: 0.0,
        };
        assert!(upright(CGSize::new(0.0, 0.0), turned(1.0, 1.0)).is_none());
        assert!(upright(CGSize::new(1920.0, 1080.0), turned(0.0, 0.0)).is_none());
        assert!(upright(CGSize::new(1920.0, 0.2), turned(1.0, 1.0)).is_none());
    }

    #[test]
    fn boxes_the_relay_refuses_are_blanked_in_place() {
        let boxed = |kind: &[u8; 4], body: &[u8]| {
            [&(body.len() as u32 + 8).to_be_bytes()[..], kind, body].concat()
        };
        let header = |time: u8| boxed(b"mvhd", &[&[0; 4][..], &[time; 8], &[7; 4]].concat());
        let movie = |time, extra: &[u8]| {
            let index = [header(time), extra.to_vec()].concat();
            [
                boxed(b"ftyp", b"mp42"),
                boxed(b"moov", &index),
                boxed(b"mdat", b"frames"),
            ]
            .concat()
        };
        let date = boxed(b"udta", &boxed(b"date", b"2026-12-01T12:34:56+0900"));
        let mut file = tempfile::tempfile().unwrap();
        file.write_all(&movie(9, &date)).unwrap();
        blank_extras(&mut file).unwrap();
        let mut bytes = Vec::new();
        file.rewind().unwrap();
        file.read_to_end(&mut bytes).unwrap();
        assert_eq!(bytes, movie(0, &boxed(b"free", &vec![0; date.len() - 8])));
    }
}
