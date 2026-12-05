import { ArrowUpRight } from 'lucide-react';

export default function SectionTitle({ kicker, title, link, onClick }: { kicker?: string; title: string; link?: string; onClick?: () => void; }) {
  return (
    <div className="section-heading">
      <div>{kicker && <div className="eyebrow">{kicker.split(/(moviemovie)/g).map((part, index) => part === 'moviemovie' ? <span className="brand-name" key={index}>{part}</span> : part)}</div>}<h2>{title}</h2></div>
      {link && <button className="text-link" onClick={onClick}>{link} <ArrowUpRight size={17} /></button>}
    </div>
  );
}
