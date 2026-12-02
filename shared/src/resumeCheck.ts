export const RESUME_CHECK_DISCLAIMER = 'Automated checklist, not a hiring decision' as const;

export interface ResumeCheckItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface ResumeAnalysisResult {
  disclaimer: typeof RESUME_CHECK_DISCLAIMER;
  wordCount: number;
  characterCount: number;
  checks: ResumeCheckItem[];
  matchedProfileSkills: string[];
  missingProfileSkills: string[];
  matchedJobSkills: string[];
  missingJobSkills: string[];
  jobTitle?: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsSkillTerm(haystackLower: string, skill: string): boolean {
  const needle = skill.trim().toLowerCase();
  if (!needle) return false;
  // Simple tokens containing alphanumeric/punctuation like C++, Node.js, CI/CD
  const escaped = escapeRegex(needle);
  const pattern = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
  return pattern.test(haystackLower) || haystackLower.includes(needle);
}

/**
 * Evaluates extracted resume text purely in memory using deterministic rules.
 */
export function analyzeResumeText(
  rawText: string,
  options: {
    profileSkills?: string[];
    jobTitle?: string;
    jobSkills?: string[];
  } = {},
): ResumeAnalysisResult {
  const text = rawText.replace(/\r\n/g, '\n').trim();
  const textLower = text.toLowerCase();
  const words = text.length === 0 ? [] : text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const characterCount = text.length;

  const hasReadableText = characterCount >= 30 && wordCount >= 5;
  const hasEmail = /[^\s@]+@[^\s@]+\.[^\s@]{2,}/.test(text);
  const hasPhone = /(?:\+?\d[\d\s\-()]{7,}\d)/.test(text);
  const hasExperienceSection = /\b(experience|employment|work history|career|projects?)\b/i.test(text);
  const hasEducationSection = /\b(education|degree|university|college|bachelor|master|b\.?tech|m\.?tech|bsc|msc)\b/i.test(
    text,
  );
  const hasSkillsSection = /\b(skills?|technologies|tools|competencies|technical)\b/i.test(text);
  const hasBullets = /(?:^|\n)\s*(?:[•*-]|\d+\.)\s+\S/.test(text) || /[•-]\s+\S/.test(text);
  const hasRecommendedLength = wordCount >= 120 && wordCount <= 1200;

  const checks: ResumeCheckItem[] = [
    {
      id: 'readable-text',
      label: 'Readable text extracted',
      passed: hasReadableText,
      detail: hasReadableText
        ? `Extracted ${wordCount} words (${characterCount} characters).`
        : 'Very little text could be read from this file. Avoid scanned-image-only PDFs.',
    },
    {
      id: 'contact-email',
      label: 'Email address present',
      passed: hasEmail,
      detail: hasEmail
        ? 'An email address was detected in your resume.'
        : 'Include a clear contact email near the top of your resume.',
    },
    {
      id: 'contact-phone',
      label: 'Phone number present',
      passed: hasPhone,
      detail: hasPhone
        ? 'A phone number was detected.'
        : 'Include a reachable phone number in your contact header.',
    },
    {
      id: 'section-experience',
      label: 'Experience or projects section',
      passed: hasExperienceSection,
      detail: hasExperienceSection
        ? 'Experience or project keywords detected.'
        : 'Add a clearly titled Experience or Projects section.',
    },
    {
      id: 'section-education',
      label: 'Education section',
      passed: hasEducationSection,
      detail: hasEducationSection
        ? 'Education details detected.'
        : 'Add an Education heading with your qualification or institution.',
    },
    {
      id: 'section-skills',
      label: 'Skills section',
      passed: hasSkillsSection,
      detail: hasSkillsSection
        ? 'Skills heading or technical summary detected.'
        : 'Add a dedicated Skills section so recruiters can scan tools quickly.',
    },
    {
      id: 'bullet-points',
      label: 'Bullet points used',
      passed: hasBullets,
      detail: hasBullets
        ? 'Bullet points or structured list items found.'
        : 'Break long paragraphs into concise bullet points highlighting measurable results.',
    },
    {
      id: 'length-range',
      label: 'Recommended length (120 to 1,200 words)',
      passed: hasRecommendedLength,
      detail:
        wordCount < 120
          ? `Currently ${wordCount} words — consider expanding responsibilities and outcomes.`
          : wordCount > 1200
            ? `Currently ${wordCount} words — consider trimming older details to keep to 1-2 pages.`
            : `Currently ${wordCount} words — right in the concise 1-2 page range.`,
    },
  ];

  const profileSkills = options.profileSkills ?? [];
  const matchedProfileSkills: string[] = [];
  const missingProfileSkills: string[] = [];
  for (const skill of profileSkills) {
    if (containsSkillTerm(textLower, skill)) {
      matchedProfileSkills.push(skill);
    } else {
      missingProfileSkills.push(skill);
    }
  }

  const jobSkills = options.jobSkills ?? [];
  const matchedJobSkills: string[] = [];
  const missingJobSkills: string[] = [];
  for (const skill of jobSkills) {
    if (containsSkillTerm(textLower, skill)) {
      matchedJobSkills.push(skill);
    } else {
      missingJobSkills.push(skill);
    }
  }

  return {
    disclaimer: RESUME_CHECK_DISCLAIMER,
    wordCount,
    characterCount,
    checks,
    matchedProfileSkills,
    missingProfileSkills,
    matchedJobSkills,
    missingJobSkills,
    ...(options.jobTitle ? { jobTitle: options.jobTitle } : {}),
  };
}
