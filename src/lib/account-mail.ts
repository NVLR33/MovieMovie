import nodemailer from 'nodemailer';
import { RequestError } from './request-validation';
export function accountMailReady() {
  return Boolean(
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASSWORD &&
    process.env.SMTP_FROM,
  );
}
export async function sendAccountCode(email: string, code: string) {
  if (!accountMailReady())
    throw new RequestError(
      'Отправка писем пока не настроена. Можно привязать Яндекс.',
      503,
    );
  const port = Number(process.env.SMTP_PORT || 465);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new RequestError('Отправка писем временно недоступна', 503);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  try {
    await transport.sendMail({
      from: process.env.SMTP_FROM,
      to: email,
      subject: 'Подтверждение запасного входа в moviemovie',
      text: `Код для привязки почты к твоему профилю moviemovie: ${code}\n\nОн действует 10 минут. Введи его только на moviemovie. Никому не пересылай код. Если ты не запрашивал привязку, просто проигнорируй письмо.`,
    });
  } catch {
    throw new RequestError(
      'Не удалось отправить письмо. Попробуй позже или привяжи Яндекс.',
      503,
    );
  } finally {
    transport.close();
  }
}
