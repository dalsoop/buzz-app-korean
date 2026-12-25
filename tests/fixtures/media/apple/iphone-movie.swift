// Copies a movie and adds a timed metadata track with a made-up place, as an iPhone writes.
import AVFoundation
let src = AVURLAsset(url: URL(fileURLWithPath: CommandLine.arguments[1]))
let out = URL(fileURLWithPath: CommandLine.arguments[2])
try? FileManager.default.removeItem(at: out)
let writer = try! AVAssetWriter(outputURL: out, fileType: .mov)
func item(_ id: AVMetadataIdentifier, _ v: String) -> AVMetadataItem {
  let i = AVMutableMetadataItem(); i.identifier = id; i.value = v as NSString
  i.dataType = kCMMetadataBaseDataType_UTF8 as String; return i }
writer.metadata = [item(.quickTimeMetadataLocationISO6709, "+37.5665+126.9780+038.0/"), item(.quickTimeMetadataMake, "Apple"),
  item(.quickTimeMetadataModel, "iPhone 17 Pro"), item(.quickTimeMetadataSoftware, "27.2"), item(.quickTimeMetadataAuthor, "Private Person"),
  item(.quickTimeMetadataCreationDate, "2026-12-01T12:34:56+0900"), item(.quickTimeMetadataContentIdentifier, "LIVE-PHOTO-ID-1234")]
let reader = try! AVAssetReader(asset: src)
var pairs: [(AVAssetReaderTrackOutput, AVAssetWriterInput)] = []
for t in src.tracks where t.mediaType == .video || t.mediaType == .audio {
  let o = AVAssetReaderTrackOutput(track: t, outputSettings: nil); reader.add(o)
  let i = AVAssetWriterInput(mediaType: t.mediaType, outputSettings: nil, sourceFormatHint: (t.formatDescriptions[0] as! CMFormatDescription))
  if t.mediaType == .video { i.transform = CGAffineTransform(a: 0, b: 1, c: -1, d: 0, tx: t.naturalSize.height, ty: 0) }
  i.metadata = [item(.quickTimeMetadataLocationISO6709, "+37.5665+126.9780+038.0/")]
  writer.add(i); pairs.append((o, i))
}
let spec: [[String: Any]] = [[kCMMetadataFormatDescriptionMetadataSpecificationKey_Identifier as String: AVMetadataIdentifier.quickTimeMetadataLocationISO6709.rawValue,
  kCMMetadataFormatDescriptionMetadataSpecificationKey_DataType as String: kCMMetadataDataType_QuickTimeMetadataLocation_ISO6709 as String]]
var desc: CMFormatDescription?
CMMetadataFormatDescriptionCreateWithMetadataSpecifications(allocator: nil, metadataType: kCMMetadataFormatType_Boxed, metadataSpecifications: spec as CFArray, formatDescriptionOut: &desc)
let mi = AVAssetWriterInput(mediaType: .metadata, outputSettings: nil, sourceFormatHint: desc)
let ad = AVAssetWriterInputMetadataAdaptor(assetWriterInput: mi); writer.add(mi)
precondition(reader.startReading()); precondition(writer.startWriting()); writer.startSession(atSourceTime: .zero)
let loc = AVMutableMetadataItem(); loc.identifier = .quickTimeMetadataLocationISO6709
loc.dataType = kCMMetadataDataType_QuickTimeMetadataLocation_ISO6709 as String; loc.value = "+37.5665+126.9780+038.0/" as NSString
precondition(ad.append(AVTimedMetadataGroup(items: [loc], timeRange: CMTimeRange(start: .zero, duration: src.duration)))); mi.markAsFinished()
let g = DispatchGroup()
for (n, (o, i)) in pairs.enumerated() { g.enter(); i.requestMediaDataWhenReady(on: DispatchQueue(label: "q\(n)")) {
  while i.isReadyForMoreMediaData { if let s = o.copyNextSampleBuffer() { i.append(s) } else { i.markAsFinished(); g.leave(); break } } } }
g.wait(); let s = DispatchSemaphore(value: 0); writer.finishWriting { s.signal() }; s.wait()
precondition(writer.status == .completed, "\(String(describing: writer.error))")
