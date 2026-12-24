import dotenv from 'dotenv';
dotenv.config();
import { Telegraf, Markup } from 'telegraf';
import { startHandler } from './handlers/startHandler.js';
import { textHandler } from './handlers/textHandler.js';
import { documentHandler } from './handlers/documentHandler.js';

const token = process.env.BOT_ID;
if (!token) throw new Error('BOT_ID is not set');

const bot = new Telegraf(token);
const userStates = new Map();

function resetState(userId) {
    const state = {
        firstText: '', secondText: '', interactionStage: 'waitingForBranch',
        currentBranch: '', storyPosition: '', lastActiveAt: Date.now(),
    };
    userStates.set(userId, state);
    return state;
}

bot.use(async (ctx, next) => {
    if (ctx.from?.id) {
        const state = userStates.get(ctx.from.id);
        if (state) state.lastActiveAt = Date.now();
    }
    await next();
});

const stateCleanupTimer = setInterval(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    for (const [userId, state] of userStates) {
        if (state.lastActiveAt < cutoff && state.interactionStage !== 'processing') {
            userStates.delete(userId);
        }
    }
}, 30 * 60 * 1000);
stateCleanupTimer.unref();

function getState(ctx) {
    return userStates.get(ctx.from?.id) ?? resetState(ctx.from.id);
}

bot.start((ctx) => startHandler(ctx, resetState(ctx.from.id)));

bot.action('choose_post', async (ctx) => {
    const state = getState(ctx);
    state.currentBranch = 'post';
    state.storyPosition = '';
    state.interactionStage = 'waitingForDate';
    await ctx.answerCbQuery();
    await ctx.reply('Вы выбрали пост. Напишите дату похода:');
});

bot.action('choose_story', async (ctx) => {
    const state = getState(ctx);
    state.currentBranch = 'story';
    state.interactionStage = 'waitingForPosition';
    await ctx.answerCbQuery();
    await ctx.reply('Сторис снизу или сверху? Выберите:', Markup.inlineKeyboard([
        [Markup.button.callback('Снизу', 'choose_position_down')],
        [Markup.button.callback('Сверху', 'choose_position_up')],
    ]));
});

for (const position of ['up', 'down']) {
    bot.action(`choose_position_${position}`, async (ctx) => {
        const state = getState(ctx);
        if (state.currentBranch !== 'story') {
            await ctx.answerCbQuery();
            await ctx.reply('Начните с /start и выберите сторис.');
            return;
        }
        state.storyPosition = position;
        state.interactionStage = 'waitingForDate';
        await ctx.answerCbQuery();
        await ctx.reply(`Сторис, ${position === 'up' ? 'сверху' : 'снизу'}. Введите дату похода:`);
    });
}

bot.on('text', async (ctx) => {
    const state = userStates.get(ctx.from.id);
    if (!state) {
        await ctx.reply('Чтобы начать, напишите /start.');
        return;
    }
    if (!state.currentBranch || (state.currentBranch === 'story' && !state.storyPosition)) {
        await ctx.reply('Начните с /start и выберите пост или сторис.');
        return;
    }
    await textHandler(ctx, state);
});

bot.on('document', async (ctx) => {
    const state = userStates.get(ctx.from.id);
    if (!state) {
        await ctx.reply('Чтобы начать, напишите /start.');
        return;
    }
    const contentType = state.currentBranch === 'post'
        ? 'post'
        : state.currentBranch === 'story' && state.storyPosition
            ? `story_${state.storyPosition}`
            : null;
    if (!contentType) {
        await ctx.reply('Начните с /start и выберите вариант оформления.');
        return;
    }
    await documentHandler(ctx, state, contentType);
});

bot.catch(async (error, ctx) => {
    console.error('Telegram update failed:', error);
    try {
        if (ctx.from?.id) resetState(ctx.from.id);
        await ctx.reply('Что-то пошло не так. Состояние сброшено — напишите /start и попробуйте ещё раз.');
    } catch (replyError) {
        console.error('Could not notify user about the error:', replyError);
    }
});

export default bot;
