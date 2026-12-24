export async function textHandler(ctx, state) {
    if (state.interactionStage === 'waitingForDate') {
        state.firstText = ctx.message.text.trim().slice(0, 100).toLocaleUpperCase('ru');
        if (!state.firstText) {
            await ctx.reply('Дата пустая. Напишите дату похода:');
            return;
        }
        state.interactionStage = 'waitingForName';
        await ctx.reply('Теперь укажите название похода:');
        return;
    }

    if (state.interactionStage === 'waitingForName') {
        state.secondText = ctx.message.text.trim().slice(0, 100).toLocaleUpperCase('ru');
        if (!state.secondText) {
            await ctx.reply('Название пустое. Напишите название похода:');
            return;
        }
        state.interactionStage = 'waitingForFile';
        await ctx.reply('Отправьте фотографию как документ, чтобы Telegram не сжал её.');
        return;
    }

    if (state.interactionStage === 'processing') {
        await ctx.reply('Изображение уже обрабатывается. Дождитесь результата.');
        return;
    }

    if (state.interactionStage === 'waitingForFile') {
        await ctx.reply('Я жду изображение как документ. Чтобы начать заново, напишите /start.');
        return;
    }

    await ctx.reply('Напишите /start, чтобы начать.');
}
