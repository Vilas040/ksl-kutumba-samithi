import { Link } from 'react-router-dom';
import { ArrowLeft, Construction } from 'lucide-react';
import { Badge, Card, getButtonClasses } from '../components/ui';

export default function ComingSoonPage({
  title,
  description,
  milestoneLabel = 'Upcoming milestone',
  icon: Icon = Construction,
}) {
  return (
    <section className="max-w-xl mx-auto py-4 sm:py-8">
      <Card variant="elevated" padding="p-6 sm:p-8" className="text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--ksl-saffron-soft)] text-[var(--ksl-saffron-text)] flex items-center justify-center">
          <Icon className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="space-y-2.5 min-w-0">
          <Badge variant="warn">{milestoneLabel}</Badge>
          <h1 className="text-[clamp(1.5rem,4vw,2rem)] font-extrabold text-[var(--ksl-text)] break-words">
            {title} &mdash; Coming soon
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
