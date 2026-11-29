export type AuthFormMode = 'login' | 'register';
export type AuthFormFields = {
  email: string;
  password: string;
  username: string;
};
export type AuthFormIssue = { field: keyof AuthFormFields; message: string };
export const passwordBytes = (password: string) =>
  new TextEncoder().encode(password).length;
/** Presentation checks mirror the current server contract, never replace server validation. */
export function authFormIssue(
  mode: AuthFormMode,
  fields: AuthFormFields,
): AuthFormIssue | null {
  const email = fields.email.trim();
  if (
    !email ||
    email.length > 254 ||
    (mode === 'register' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  )
    return {
      field: 'email',
      message:
        'Проверь адрес почты: нужен полный адрес, не длиннее 254 символов.',
    };
  if (!fields.password || (mode === 'register' && fields.password.length < 8))
    return {
      field: 'password',
      message:
        mode === 'register'
          ? 'Для нового аккаунта нужен пароль от 8 символов.'
          : 'Введи пароль от своего аккаунта.',
    };
  if (passwordBytes(fields.password) > 72)
    return {
      field: 'password',
      message:
        'Пароль превышает лимит 72 байта. Кириллица и эмодзи занимают больше одного байта; пароль не обрезается автоматически.',
    };
  if (
    mode === 'register' &&
    (fields.username.trim().length < 3 || fields.username.trim().length > 24)
  )
    return {
      field: 'username',
      message:
        'Имя пользователя должно содержать от 3 до 24 символов без пробелов по краям.',
    };
  return null;
}
/** Do not render arbitrary JSON/HTML responses as authentication errors or accept a false success. */
export function authResponseMessage(data: unknown, fallback: string) {
  if (
    !data ||
    typeof data !== 'object' ||
    !('error' in data) ||
    typeof data.error !== 'string' ||
    !data.error.trim()
  )
    return fallback;
  return data.error.slice(0, 700);
}
export function authResponseHasUser(data: unknown) {
  if (
    !data ||
    typeof data !== 'object' ||
    !('user' in data) ||
    !data.user ||
    typeof data.user !== 'object' ||
    !('id' in data.user)
  )
    return false;
  return Number.isSafeInteger(data.user.id) && Number(data.user.id) > 0;
}
