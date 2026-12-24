function escapeXml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
    })[character]);
}

function svg(width, height, content) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${content}</svg>`;
}

function gradient(id, width, height, y, rectHeight, horizontal = false) {
    const direction = horizontal ? 'x1="100%" y1="0%" x2="40%" y2="0%"' : 'x1="0%" y1="0%" x2="0%" y2="100%"';
    return svg(width, height, `<defs><linearGradient id="${id}" ${direction}><stop offset="0%" stop-color="rgb(25,91,108)" stop-opacity="0"/><stop offset="100%" stop-color="rgb(25,91,108)" stop-opacity="1"/></linearGradient></defs><rect x="0" y="${y}" width="${width}" height="${rectHeight}" fill="url(#${id})"/>`);
}

function text(width, height, firstText, secondText, y1, y2, size, anchor = 'start') {
    const x = anchor === 'middle' ? width / 2 : 50;
    return svg(width, height, `<text x="${x}" y="${y1}" font-family="Century Gothic, sans-serif" font-size="${size}" fill="white" text-anchor="${anchor}">${escapeXml(firstText)}</text><text x="${x}" y="${y2}" font-family="Century Gothic, sans-serif" font-size="${size}" fill="white" text-anchor="${anchor}">${escapeXml(secondText)}</text>`);
}

export const createGradientSvg = (width, height = width) => gradient('postGradient', width, height, height * 0.72, height * 0.28);
export const createTextSvg = (width, first, second, height = width) => text(width, height, first, second, height - 150, height - 40, 65, 'middle');
export const createStoryUpGradientSvg = (width, height) => gradient('storyTopGradient', width, height, 0, height * 0.18, true);
export const createStoryUpTextSvg = (width, first, second, height) => text(width, height, first, second, 100, 200, 60);
export const createStoryDownGradientSvg = (width, height) => gradient('storyBottomGradient', width, height, height * 0.82, height * 0.18, true);
export const createStoryDownTextSvg = (width, first, second, height) => text(width, height, first, second, height - 180, height - 80, 60);
