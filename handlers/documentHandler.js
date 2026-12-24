import sharp from 'sharp';
import { fetchImageFromTelegram } from '../helpers.js';
import { convertHeicToJpeg, processImage } from '../imageProcessing/processImage.js';

// One image conversion at a time keeps peak memory use predictable on a small host.
let processingQueue = Promise.resolve();

function isHeicDocument(document, buffer) {
    const mime = document.mime_type?.toLowerCase() ?? '';
    const name = document.file_name?.toLowerCase() ?? '';
    const brand = buffer.toString('ascii', 8, 12).toLowerCase();
    return mime.includes('heic') || mime.includes('heif') || /\.hei[cf]$/.test(name)
        || ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand);
}

async function processDocument(ctx, state, contentType) {
    const document = ctx.message.document;
    if (document.file_size && document.file_size > 20 * 1024 * 1024) {
        throw new Error('Файл больше 20 МБ. Отправьте изображение меньшего размера.');
    }

    await ctx.reply('Загружаю и обрабатываю изображение…');
    let buffer = await fetchImageFromTelegram(ctx, document.file_id);
    let heic = isHeicDocument(document, buffer);

    if (!heic) {
        try {
            const metadata = await sharp(buffer, { limitInputPixels: 40_000_000 }).metadata();
            heic = metadata.format === 'heif' || metadata.format === 'heic';
        } catch {
            // Some libvips builds cannot inspect HEIC. The converter can still decode it.
            heic = true;
        }
    }
    if (heic) buffer = await convertHeicToJpeg(buffer);

    const output = await processImage(buffer, state.firstText, state.secondText, contentType);
    await ctx.replyWithDocument({ source: output, filename: 'gorny-club-image.png' });
    await ctx.reply('Готово! Чтобы сделать ещё одну картинку, напишите /start.');
}

export async function documentHandler(ctx, state, contentType) {
    if (state.interactionStage !== 'waitingForFile') {
        await ctx.reply('Сначала завершите ввод даты и названия. Для нового процесса напишите /start.');
        return;
    }

    // Change the stage before the first await so duplicate uploads cannot start twice.
    state.interactionStage = 'processing';
    const job = processingQueue.then(() => processDocument(ctx, state, contentType));
    processingQueue = job.catch(() => {});

    try {
        await job;
        state.interactionStage = 'done';
    } catch (error) {
        console.error('Image processing failed:', error);
        state.firstText = '';
        state.secondText = '';
        state.currentBranch = '';
        state.storyPosition = '';
        state.interactionStage = 'waitingForBranch';
        const message = error.message?.startsWith('Файл больше')
            ? error.message
            : 'Не получилось обработать файл. Состояние сброшено — напишите /start и попробуйте ещё раз.';
        try {
            await ctx.reply(message);
        } catch (replyError) {
            console.error('Could not notify user about image error:', replyError);
        }
    }
}
