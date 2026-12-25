// Writes a synthetic HEIC like an iPhone's: Display P3, turned by EXIF
// orientation 6, with a made-up place, maker note, thumbnail and depth map.
import CoreVideo
import ImageIO
import UniformTypeIdentifiers
let out = URL(fileURLWithPath: CommandLine.arguments[1])
let (w, h) = (Int(CommandLine.arguments[2])!, Int(CommandLine.arguments[3])!)
let p3 = CGColorSpace(name: CGColorSpace.displayP3)!
let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: p3,
                    bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
// stored: left half greenish, right half reddish, both within sRGB; top-left corner block white
ctx.setFillColor(CGColor(colorSpace: p3, components: [0.5, 0.7, 0.3, 1])!); ctx.fill(CGRect(x: 0, y: 0, width: w/2, height: h))
ctx.setFillColor(CGColor(colorSpace: p3, components: [0.8, 0.3, 0.25, 1])!); ctx.fill(CGRect(x: w/2, y: 0, width: w - w/2, height: h))
ctx.setFillColor(CGColor(colorSpace: p3, components: [1, 1, 1, 1])!); ctx.fill(CGRect(x: 0, y: h - h/8, width: w/8, height: h/8))
let image = ctx.makeImage()!
let dst = CGImageDestinationCreateWithURL(out as CFURL, UTType.heic.identifier as CFString, 1, nil)!
let props: [CFString: Any] = [
  kCGImagePropertyOrientation: 6,
  kCGImageDestinationEmbedThumbnail: true,
  kCGImagePropertyGPSDictionary: [kCGImagePropertyGPSLatitude: 37.5665, kCGImagePropertyGPSLatitudeRef: "N",
                                  kCGImagePropertyGPSLongitude: 126.9780, kCGImagePropertyGPSLongitudeRef: "E"],
  kCGImagePropertyTIFFDictionary: [kCGImagePropertyTIFFMake: "Apple", kCGImagePropertyTIFFModel: "iPhone 17 Pro",
                                   kCGImagePropertyTIFFArtist: "Private Person"],
  kCGImagePropertyExifDictionary: [kCGImagePropertyExifDateTimeOriginal: "2026:12:01 12:34:56",
                                   kCGImagePropertyExifBodySerialNumber: "SERIAL-1234"],
  kCGImagePropertyMakerAppleDictionary: ["17": "LIVE-PHOTO-ID-1234"],
]
CGImageDestinationAddImage(dst, image, props as CFDictionary)
let (dw, dh) = (64, 48)
let depth = Data(count: dw * dh * 2)
let info: [CFString: Any] = [
  kCGImageAuxiliaryDataInfoData: depth,
  kCGImageAuxiliaryDataInfoDataDescription: [kCGImagePropertyPixelFormat: kCVPixelFormatType_DisparityFloat16,
    kCGImagePropertyWidth: dw, kCGImagePropertyHeight: dh, kCGImagePropertyBytesPerRow: dw * 2] as [CFString: Any]]
CGImageDestinationAddAuxiliaryDataInfo(dst, kCGImageAuxiliaryDataTypeDisparity, info as CFDictionary)
precondition(CGImageDestinationFinalize(dst))
