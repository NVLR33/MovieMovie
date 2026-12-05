import { ArrowRight, LockKeyhole } from 'lucide-react';

export default function Gate({
  title,
  description,
  auth,
}: {
  title: string;
  description: string;
  auth: () => void;
}) {
  return (
    <div className="gate">
      <div>
        <LockKeyhole size={32} />
      </div>
      <span className="eyebrow">ТОЛЬКО ДЛЯ УЧАСТНИКОВ</span>
      <h1>{title}</h1>
      <p>{description}</p>
      <button className="primary-btn" onClick={auth}>
        Войти или зарегистрироваться <ArrowRight size={17} />
      </button>
    </div>
  );
}
