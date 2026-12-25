# iPhone photo and video fixtures

Synthetic files with a made-up person and place, for the conversion that macOS
itself does (`src-tauri/src/relay/system_media.rs`).

- `iphone.heic` is a 640×480 Display P3 picture turned by EXIF orientation 6. It
  carries a place, device, serial number, maker note, artist, capture time,
  thumbnail and depth map.
- `iphone.mov` is one second of 640×360 HLG 10-bit HEVC turned by its track
  matrix, with two AAC tracks, a timed metadata track with a place, and the same
  kind of details on the movie and on every track.
- `telemetry.mp4` is H.264 with a place inside the video stream (SEI user data).
- `unknown-codec.mov` is Cinepak, which macOS no longer decodes.

Made on macOS 27 with ffmpeg 9.0.2 and the two Swift programs here:

```sh
swiftc -O iphone-photo.swift -o photo && ./photo iphone.heic 640 480
ffmpeg -f lavfi -i testsrc2=s=640x360:r=30 -f lavfi -i sine=440:r=48000 \
  -f lavfi -i sine=880:r=48000 -t 1 -map 0 -map 1 -map 2 \
  -vf 'format=p010le,setparams=color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc' \
  -c:v hevc_videotoolbox -profile:v main10 -b:v 600k -tag:v hvc1 \
  -color_primaries bt2020 -color_trc arib-std-b67 -colorspace bt2020nc \
  -c:a aac -ac 2 -b:a 48k hdr.mov
swiftc -O iphone-movie.swift -o movie && ./movie hdr.mov iphone.mov
ffmpeg -f lavfi -i testsrc2=s=128x72:r=10 -t 1 -c:v libx264 -pix_fmt yuv420p \
  -bsf:v 'h264_metadata=sei_user_data=086f3693b7b34f2c965321492feee5b8+PLACE+37.5665+126.9780' \
  telemetry.mp4
ffmpeg -f lavfi -i testsrc2=s=64x64:r=5 -t 1 -c:v cinepak unknown-codec.mov
```
