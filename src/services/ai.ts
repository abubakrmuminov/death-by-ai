import { GoogleGenerativeAI } from '@google/generative-ai';
import { config } from '../config/index.js';

class AIService {
  private currentKeyIndex = 0;

  private getClient() {
    const key = config.apiKeys[this.currentKeyIndex]!;
    return new GoogleGenerativeAI(key);
  }

  private rotateKey() {
    this.currentKeyIndex = (this.currentKeyIndex + 1) % config.apiKeys.length;
  }

  async generateScenario(onRetry?: (err: any) => void): Promise<string> {
    return this.withRotation(async (model) => {
      const prompt = `Ты — Мастер Смерти. Создай ОЧЕНЬ короткую (максимум 2 предложения) экстремальную ситуацию на русском языке. 
      Тон: мрачный, лаконичный. Без приветствий. 
      КРИТИЧЕСКИ ВАЖНО: 
      1. РАЗНООБРАЗИЕ: Сценарии должны быть не только природными, но и ТЕХНОГЕННЫМИ/УРБАНИСТИЧЕСКИМИ (лаборатории, заводы, крыши небоскребов, лифтовые шахты, подлодки).
      2. ОПИСЫВАЙ ТОЛЬКО ОПАСНОСТЬ И ОКРУЖЕНИЕ. ЗАПРЕЩЕНО давать готовые решения.
      3. Ситуация ОБЯЗАНА быть потенциально выживаемой. Всегда добавляй ОДНУ деталь окружения, за которую можно зацепиться (выступ, кабель, зазор, ослабленный болт, тень).
      4. ЗАПРЕЩЕНО использовать слова "невозможно", "абсолютно гладкий", "никаких шансов".
      5. У игрока НЕТ предметов.
      Примеры: 
      - "Ты заперт в серверной, где начался пожар и включилась система газового пожаротушения. Тяжелая бронированная дверь заперта снаружи, а на стене видна техническая ниша с пучком кабелей."
      - "Ты стоишь на краю стрелы строительного крана на высоте 40 этажей, а сильный порыв ветра начинает толкать тебя в пропасть. Твои пальцы нащупывают лишь ржавую заклепку, а за спиной болтается незакрепленный страховочный трос."`;
      const result = await model.generateContent(prompt);
      return result.response.text().trim();
    }, onRetry);
  }

  async analyzeAnswers(scenarios: { id: number, scenario: string, answer: string }[], mode: 'judgement' | 'lone', onRetry?: (err: any) => void): Promise<any[]> {
    return this.withRotation(async (model) => {
      const prompt = mode === 'lone' 
        ? `Ты — Мастер Смерти. Из списка ответов выбери ТОЛЬКО ОДНОГО выжившего. 
           Дай максимально короткий и хлесткий вердикт на русском (одно предложение).
           Верни JSON массив: [{"id": number, "survived": boolean, "reason": "вердикт"}].
           Данные: ${JSON.stringify(scenarios)}`
        : `Ты — Мастер Смерти. Проанализируй ответы. Если план хоть немного разумен — дай шанс. Если чушь — смерть. 
           Вердикт должен быть ОЧЕНЬ коротким (одно предложение).
           Верни JSON массив: [{"id": number, "survived": boolean, "reason": "вердикт"}].
           Данные: ${JSON.stringify(scenarios)}`;
      
      const result = await model.generateContent(prompt);
      const text = result.response.text();
      const jsonMatch = text.match(/\[.*\]/s);
      return jsonMatch ? JSON.parse(jsonMatch[0]) : [];
    }, onRetry);
  }

  private async withRotation<T>(fn: (model: any) => Promise<T>, onRetry?: (err: any) => void): Promise<T> {
    const startindex = this.currentKeyIndex;
    do {
      try {
        const client = this.getClient();
        const model = client.getGenerativeModel({ model: 'gemini-3.5-flash' });
        return await fn(model);
      } catch (error: any) {
        const isRetryable = error.status === 429 || error.status === 500 || error.status === 503 || error.status === 504 || 
                            error.message?.includes('429') || error.message?.includes('503');
                            
        if (isRetryable) {
          if (onRetry) onRetry(error);
          console.warn(`AI Error ${error.status || 'unknown'} for key ${this.currentKeyIndex}, rotating/retrying...`);
          this.rotateKey();
          await new Promise(r => setTimeout(r, 1000)); // Short delay before retry
          if (this.currentKeyIndex === startindex) {
             throw new Error('All API keys failed or rate limited');
          }
        } else {
          throw error;
        }
      }
    } while (true);
  }
}

export const aiService = new AIService();
