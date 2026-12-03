import { Briefcase, Code2, Database, ExternalLink, Globe, Terminal, UserCheck } from 'lucide-react';

export interface ProfileLinksData {
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  leetcodeUrl?: string | null;
  hackerrankUrl?: string | null;
  kaggleUrl?: string | null;
  portfolioUrl?: string | null;
  otherLinkLabel?: string | null;
  otherLinkUrl?: string | null;
}

export function ProfileLinksBar({ links }: { links: ProfileLinksData | null | undefined }) {
  if (!links) return null;

  const items: Array<{ label: string; url: string; icon: React.ReactNode }> = [];
  if (links.linkedinUrl) {
    items.push({
      label: 'LinkedIn',
      url: links.linkedinUrl,
      icon: <UserCheck className="h-3.5 w-3.5 text-[var(--color-primary)]" />,
    });
  }
  if (links.githubUrl) {
    items.push({
      label: 'GitHub',
      url: links.githubUrl,
      icon: <Code2 className="h-3.5 w-3.5 text-[var(--color-primary)]" />,
    });
  }
  if (links.leetcodeUrl) {
    items.push({
      label: 'LeetCode',
      url: links.leetcodeUrl,
      icon: <Terminal className="h-3.5 w-3.5 text-[var(--color-primary)]" />,
    });
  }
  if (links.hackerrankUrl) {
    items.push({
      label: 'HackerRank',
      url: links.hackerrankUrl,
      icon: <Briefcase className="h-3.5 w-3.5 text-[var(--color-primary)]" />,
    });
  }
  if (links.kaggleUrl) {
    items.push({
      label: 'Kaggle',
      url: links.kaggleUrl,
      icon: <Database className="h-3.5 w-3.5 text-[var(--color-primary)]" />,
    });
  }
  if (links.portfolioUrl) {
    items.push({
      label: 'Portfolio',
      url: links.portfolioUrl,
      icon: <Globe className="h-3.5 w-3.5 text-[var(--color-primary)]" />,
    });
  }
  if (links.otherLinkUrl) {
    items.push({
      label: links.otherLinkLabel?.trim() || 'Other link',
      url: links.otherLinkUrl,
      icon: <ExternalLink className="h-3.5 w-3.5 text-[var(--color-primary)]" />,
    });
  }

  if (items.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <a
          key={`${item.label}-${item.url}`}
          href={item.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-text)] hover:border-[var(--color-primary)] hover:bg-[var(--color-sunken)] transition-colors duration-150"
        >
          {item.icon}
          <span>{item.label}</span>
          <ExternalLink className="h-3 w-3 text-[var(--color-text-muted)]" />
        </a>
      ))}
    </div>
  );
}
