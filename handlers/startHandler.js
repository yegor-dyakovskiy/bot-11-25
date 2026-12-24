import { Markup } from 'telegraf';

export async function startHandler(ctx, state) {
    state.interactionStage = 'waitingForBranch';
    state.currentBranch = '';
    state.storyPosition = '';
    state.firstText = '';
    state.secondText = '';
    await ctx.reply('Добро пожаловать! Выберите, что нужно сделать:', Markup.inlineKeyboard([
        [Markup.button.callback('Выбрать пост', 'choose_post')],
        [Markup.button.callback('Выбрать сторис', 'choose_story')],
    ]));
}
