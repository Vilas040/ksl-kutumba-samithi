import { Link } from 'react-router-dom';
import { ArrowLeft, Construction } from 'lucide-react';
import { Badge, Card, getButtonClasses } from '../components/ui';

function ComingSoonIllustration({ type }) {
  if (type === 'daily') {
    return (
      <svg viewBox="0 0 120 96" className="w-24 h-20 mx-auto" aria-hidden="true">
        <rect
          x="26"
          y="14"
          width="52"
          height="68"
          rx="10"
          fill="var(--ksl-surface-subtle)"
          stroke="var(--ksl-border-strong)"
          strokeWidth="2.5"
        />
        <path
          d="M38 32 H66 M38 44 H62 M38 56 H54"
          stroke="var(--ksl-saffron-text)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle
          cx="82"
          cy="62"
          r="16"
          fill="var(--ksl-teal-soft)"
          stroke="var(--ksl-teal-text)"
          strokeWidth="2.5"
        />
        <text
          x="82"
          y="67"
          textAnchor="middle"
          fontSize="16"
          fontWeight="800"
          fill="var(--ksl-teal-text)"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          ₹
        </text>
      </svg>
    );
  }

  if (type === 'saala') {
    return (
      <svg viewBox="0 0 120 96" className="w-24 h-20 mx-auto" aria-hidden="true">
        <circle
          cx="46"
          cy="48"
          r="22"
          fill="var(--ksl-saffron-soft)"
          stroke="var(--ksl-saffron-text)"
          strokeWidth="2.5"
        />
        <circle
          cx="74"
          cy="48"
          r="22"
          fill="var(--ksl-teal-soft)"
          stroke="var(--ksl-teal-text)"
          strokeWidth="2.5"
        />
        <path
          d="M44 48 H76 M68 41 L76 48 L68 55"
          fill="none"
          stroke="var(--ksl-text)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return null;
}

export default function ComingSoonPage({
  title,
  description,
  milestoneLabel = 'Upcoming milestone',
  icon: Icon = Construction,
  illustration = null,
}) {
  return (
    <section className="max-w-xl mx-auto py-4 sm:py-8">
      <Card variant="elevated" padding="p-6 sm:p-8" className="text-center space-y-5">
        {illustration ? (
          <ComingSoonIllustration type={illustration} />
        ) : (
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--ksl-saffron-soft)] text-[var(--ksl-saffron-text)] flex items-center justify-center">
            <Icon className="w-7 h-7" aria-hidden="true" />
          </div>
        )}

        <div className="space-y-2.5 min-w-0">
          <Badge variant="warn">{milestoneLabel}</Badge>
          <h1 className="text-[clamp(1.5rem,4vw,2rem)] font-extrabold text-[var(--ksl-text)] break-words">
            {title}
          </h1>
          <p className="text-sm sm:text-base text-[var(--ksl-text-muted)] leading-relaxed break-words">
            {description}
          </p>
        </div>

        <div className="pt-1 flex justify-center">
          <Link to="/" className={getButtonClasses({ variant: 'primary' })}>
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </div>
      </Card>
    </section>
  );
}
