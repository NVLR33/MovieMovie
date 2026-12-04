export const REPORT_KINDS = { metadata: 'Ошибка в данных тайтла', playback: 'Не работает видео или трейлер', display: 'Проблема с отображением', functionality: 'Не работает функция', other: 'Другое' } as const;
export const REPORT_STATUSES = { new: 'Новая', in_progress: 'В работе', resolved: 'Исправлена', dismissed: 'Закрыта без исправления' } as const;
export type ReportStatus = keyof typeof REPORT_STATUSES;
export type IssueReport = {
  id: number; userId: number | null; author: string | null; movieId: number | null; movieTitle: string | null;
  kind: keyof typeof REPORT_KINDS; description: string; pagePath: string; status: ReportStatus;
  note: string; reviewer: string | null; version: number; createdAt: string; updatedAt: string;
};
