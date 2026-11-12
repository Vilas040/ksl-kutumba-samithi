import { Link } from 'react-router-dom';
import { ArrowLeft, Construction } from 'lucide-react';

export default function ComingSoonPage({
  title,
  description,
  milestoneLabel = 'Upcoming milestone',
  icon: Icon = Construction,
}) {
  return (
    <section className="max-w-xl mx-auto py-4 sm:py-8">
      <div className="rounded-3xl bg-white/95 border border-[#EADFD2] p-6 sm:p-8 shadow-xs text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#FDE8DC] text-[#C94F1D] flex items-center justify-center">
          <Icon className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2 min-w-0">
          <span className="inline-block text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#FFF2DF] text-[#9A5B13]">
            {milestoneLabel}
          </span>
          <h1 className="text-[clamp(1.5rem,4vw,2rem)] font-extrabold text-[#231B15] break-words">
            {title} — Coming soon
          </h1>
          <p className="text-sm sm:text-base text-[#5C4B3E] leading-relaxed break-words">
            {description}
          </p>
        </div>

        <div className="pt-1 flex justify-center">
          <Link
            to="/"
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#E86A33] hover:bg-[#D55924] text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

