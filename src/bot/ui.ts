import { Bot, Context, Api, type RawApi } from 'grammy';

// Extension to support the March 2026 Bot API 9.5+ sendMessageDraft
// Note: In a real environment, we would use the latest grammy version that supports this.
// Here we implement a helper that uses the raw API.

export async function streamMessage(api: Api<RawApi>, chatId: number | string, text: string) {
  // Simulating the smooth streaming experience mentioned by the user
  // Using the Bot API 9.5+ draft feature if available, else falling back to editMessageText
  
  try {
    // @ts-ignore
    const msg = await (api.raw as any).sendMessageDraft({
      chat_id: Number(chatId),
      text: "⚡️ *Анализирую ваши шансы...*",
      parse_mode: "Markdown",
      stream: true
    });

    const chunks = text.split(' ');
    let currentText = "";
    for (const chunk of chunks) {
      currentText += chunk + " ";
      // @ts-ignore
      await (api.raw as any).updateMessageDraft({
        chat_id: Number(chatId),
        message_id: msg.message_id,
        text: currentText
      });
      await new Promise(r => setTimeout(r, 100)); // Smooth "streaming" effect
    }
  } catch (e) {
    // Fallback to standard messaging if draft API is not found (compatibility)
    await api.sendMessage(chatId, text, { parse_mode: "Markdown" });
  }
}
