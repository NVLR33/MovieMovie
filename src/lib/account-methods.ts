export type AccountMethods = {
  email: string | null;
  telegram: boolean;
  yandex: boolean;
  needsBackup: boolean;
  recent: boolean;
  available: { email: boolean; telegram: boolean; yandex: boolean };
};
export function backupNeeded(methods: {
  email: boolean;
  telegram: boolean;
  yandex: boolean;
}) {
  return !(methods.telegram && (methods.email || methods.yandex));
}
export function backupEmail(value: unknown) {
  if (typeof value !== 'string') throw new Error('Укажи почту');
  const email = value.trim().toLowerCase();
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.endsWith('.local')
  )
    throw new Error('Укажи действительную почту');
  return email;
}
export function backupPassword(value: unknown) {
  if (
    typeof value !== 'string' ||
    value.length < 8 ||
    new TextEncoder().encode(value).length > 72
  )
    throw new Error('Пароль — от 8 символов, не больше 72 байт');
  return value;
}
