import heicConvert from 'heic-convert';
import sharp from 'sharp';
import {
    createGradientSvg, createTextSvg,
    createStoryUpGradientSvg, createStoryDownGradientSvg,
    createStoryUpTextSvg, createStoryDownTextSvg,
} from '../variables/svgTemplates.js';

export async function convertHeicToJpeg(buffer) {
    // Lower JPEG quality reduces the intermediate buffer; the final output is resized by sharp.
    return heicConvert({ buffer, format: 'JPEG', quality: 0.72 });
}

export async function processImage(buffer, firstText, secondText, contentType) {
    const isPost = contentType === 'post';
    if (!isPost && contentType !== 'story_up' && contentType !== 'story_down') {
        throw new Error(`Unknown content type: ${contentType}`);
    }

    const width = 1080;
    const height = isPost ? 1080 : 1920;
    let gradientSvg;
    let textSvg;
    if (isPost) {
        gradientSvg = createGradientSvg(width, height);
        textSvg = createTextSvg(width, firstText, secondText, height);
    } else if (contentType === 'story_up') {
        gradientSvg = createStoryUpGradientSvg(width, height);
        textSvg = createStoryUpTextSvg(width, firstText, secondText, height);
    } else {
        gradientSvg = createStoryDownGradientSvg(width, height);
        textSvg = createStoryDownTextSvg(width, firstText, secondText, height);
    }

    // Keep resize, crop and compositing in one libvips pipeline to avoid an
    // extra full-size decoded image and PNG buffer in memory.
    return sharp(buffer, { limitInputPixels: 40_000_000, sequentialRead: true })
        .rotate()
        .resize(width, height, { fit: 'cover', position: 'centre', kernel: 'lanczos3' })
        .composite([{ input: Buffer.from(gradientSvg) }, { input: Buffer.from(textSvg) }])
        .png({ compressionLevel: 6, palette: true })
        .toBuffer();
}
