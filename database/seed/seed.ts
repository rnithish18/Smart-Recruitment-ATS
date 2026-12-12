import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import argon2 from 'argon2';
import {
  ApplicationStatus,
  EmploymentType,
  InterviewStatus,
  InterviewType,
  JobStatus,
  NotificationStatus,
  OfferStatus,
  OfferTemplateStatus,
  OnboardingOwnerType,
  OnboardingTaskStatus,
  PrismaClient,
  Recommendation,
  WorkMode,
} from '@prisma/client';

const prisma = new PrismaClient();

function daysAgo(days: number, hour = 10): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour, 0, 0, 0);
  return d;
}

function daysFromNow(days: number, hour = 10): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour, 0, 0, 0);
  return d;
}

function buildSamplePdfBuffer(
  candidateName: string,
  email: string,
  phone: string,
  headline: string,
  skills: string[],
): Buffer {
  const clean = (val: string) => val.replace(/[()\\]/g, '');
  const lines = [
    `${clean(candidateName)} - ${clean(headline)}`,
    `Email: ${clean(email)} | Phone: ${clean(phone)}`,
    'EXPERIENCE',
    `- Delivered production systems and collaborated with cross-functional teams`,
    'EDUCATION',
    '- Bachelor of Engineering in Computer Science',
    'SKILLS',
    `- ${clean(skills.join(', '))}`,
  ];
  const ops = lines
    .map((line, idx) => `BT /F1 11 Tf 56 ${740 - idx * 20} Td (${line}) Tj ET`)
    .join('\n');
  const stream = ops;
  const obj1 = '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj';
  const obj2 = '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj';
  const obj3 =
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj';
  const obj4 = `4 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj`;
  const obj5 = '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj';
  const header = '%PDF-1.4\n';
  const objs = [obj1, obj2, obj3, obj4, obj5];
  let body = header;
  const offsets: number[] = [];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += `${obj}\n`;
  }
  const xrefStart = Buffer.byteLength(body, 'utf8');
  const xrefLines = [
    'xref',
    `0 ${objs.length + 1}`,
    '0000000000 65535 f ',
    ...offsets.map((off) => `${String(off).padStart(10, '0')} 00000 n `),
    `trailer << /Size ${objs.length + 1} /Root 1 0 R >>`,
    'startxref',
    String(xrefStart),
    '%%EOF',
  ];
  return Buffer.from(body + xrefLines.join('\n'), 'utf8');
}

const CANDIDATES = [
  { name: 'Asha Nair', city: 'Bengaluru', headline: 'Backend Engineer (Node.js & PostgreSQL)', years: 4, skills: ['Node.js', 'TypeScript', 'PostgreSQL', 'REST APIs'] },
  { name: 'Rohan Mehta', city: 'Mumbai', headline: 'Frontend Engineer (React & TypeScript)', years: 3, skills: ['React', 'TypeScript', 'CSS', 'Accessibility'] },
  { name: 'Priya Iyer', city: 'Chennai', headline: 'Operations Team Lead', years: 6, skills: ['Logistics', 'Fleet Planning', 'SQL', 'Excel'] },
  { name: 'Kabir Sen', city: 'Kolkata', headline: 'Data Analyst', years: 3, skills: ['SQL', 'Python', 'Statistics', 'Dashboards'] },
  { name: 'Meera Rao', city: 'Hyderabad', headline: 'QA Automation Engineer', years: 4, skills: ['Playwright', 'TypeScript', 'API Testing', 'CI/CD'] },
  { name: 'Vikram Kulkarni', city: 'Pune', headline: 'Full-Stack Developer', years: 5, skills: ['React', 'Node.js', 'PostgreSQL', 'Docker'] },
  { name: 'Ananya Chatterjee', city: 'Kolkata', headline: 'Product Designer', years: 4, skills: ['Figma', 'Design Systems', 'User Research', 'WCAG'] },
  { name: 'Siddharth Joshi', city: 'Bengaluru', headline: 'Site Reliability Engineer', years: 5, skills: ['Linux', 'PostgreSQL', 'Monitoring', 'Terraform'] },
  { name: 'Divya Menon', city: 'Kochi', headline: 'Technical Recruiter', years: 3, skills: ['Sourcing', 'Interviewing', 'ATS', 'Stakeholder Management'] },
  { name: 'Karthik Subramanian', city: 'Chennai', headline: 'Supply Chain Analyst', years: 4, skills: ['Inventory', 'SQL', 'Forecasting', 'ERP'] },
  { name: 'Neha Deshmukh', city: 'Pune', headline: 'Backend Developer', years: 2, skills: ['TypeScript', 'Express', 'Prisma', 'PostgreSQL'] },
  { name: 'Arjun Verma', city: 'Delhi', headline: 'Fleet Operations Coordinator', years: 3, skills: ['Dispatch', 'Route Optimization', 'Compliance'] },
  { name: 'Sneha Reddy', city: 'Hyderabad', headline: 'Security Engineer', years: 4, skills: ['AppSec', 'OWASP', 'Node.js', 'Threat Modeling'] },
  { name: 'Manish Tiwari', city: 'Lucknow', headline: 'Junior Software Engineer', years: 1, skills: ['JavaScript', 'React', 'SQL', 'Git'] },
  { name: 'Kavya Krishnan', city: 'Bengaluru', headline: 'Engineering Manager', years: 8, skills: ['Architecture', 'Mentoring', 'Delivery', 'PostgreSQL'] },
  { name: 'Pranav Gupta', city: 'Noida', headline: 'Business Analyst', years: 3, skills: ['Requirements', 'SQL', 'Process Mapping', 'Reporting'] },
  { name: 'Ishita Banerjee', city: 'Kolkata', headline: 'Customer Success Specialist', years: 2, skills: ['Onboarding', 'Account Management', 'Documentation'] },
  { name: 'Rajeshwari Pillai', city: 'Thiruvananthapuram', headline: 'Database Administrator', years: 6, skills: ['PostgreSQL', 'Performance Tuning', 'Backups'] },
  { name: 'Devendra Chauhan', city: 'Jaipur', headline: 'Warehouse Supervisor', years: 5, skills: ['Inventory Control', 'Safety', 'Shift Planning'] },
  { name: 'Pooja Bhatia', city: 'Chandigarh', headline: 'UI Developer', years: 3, skills: ['React', 'Tailwind CSS', 'HTML', 'Accessibility'] },
  { name: 'Nikhil Agarwal', city: 'Gurugram', headline: 'Finance & Payroll Associate', years: 4, skills: ['Payroll', 'Compliance', 'Excel', 'Reconciliation'] },
  { name: 'Shruti Hegde', city: 'Bengaluru', headline: 'Platform Engineer', years: 5, skills: ['Node.js', 'PostgreSQL', 'Redis', 'Observability'] },
  { name: 'Tarun Malhotra', city: 'Delhi', headline: 'Account Executive', years: 4, skills: ['B2B Sales', 'Freight', 'Negotiation'] },
  { name: 'Lakshmi Narayanan', city: 'Coimbatore', headline: 'Manual & API Tester', years: 2, skills: ['Test Plans', 'Postman', 'Regression', 'SQL'] },
  { name: 'Gaurav Saxena', city: 'Indore', headline: 'Software Intern', years: 0, skills: ['TypeScript', 'React', 'Git'] },
  { name: 'Bhavna Parmar', city: 'Ahmedabad', headline: 'HR Operations Executive', years: 3, skills: ['Onboarding', 'HRIS', 'Documentation'] },
  { name: 'Yashwant Rao', city: 'Nagpur', headline: 'Logistics Planner', years: 4, skills: ['Freight', 'Routing', 'Vendor Management'] },
  { name: 'Ritu Sharma', city: 'Jaipur', headline: 'Content & Technical Writer', years: 3, skills: ['API Docs', 'User Guides', 'Markdown'] },
  { name: 'Aditya Sengupta', city: 'Kolkata', headline: 'Backend Engineer', years: 4, skills: ['Node.js', 'PostgreSQL', 'Testing', 'Queues'] },
  { name: 'Swati Mishra', city: 'Bhopal', headline: 'Data Operations Specialist', years: 2, skills: ['SQL', 'Data Cleaning', 'Reporting'] },
];

async function main() {
  const isProductionSeed =
    process.argv.includes('--prod') || process.env.NODE_ENV === 'production';

  let seedPassword: string | undefined;
  if (isProductionSeed) {
    const demoPassword = process.env.DEMO_PASSWORD;
    if (
      !demoPassword ||
      demoPassword.length < 10 ||
      demoPassword.toLowerCase().includes('replace-with') ||
      demoPassword.toLowerCase().includes('change_me')
    ) {
      throw new Error(
        'Production seed refused: DEMO_PASSWORD must be set in the environment and be at least 10 characters.',
      );
    }
    seedPassword = demoPassword;
  } else {
    seedPassword = process.env.SEED_PASSWORD || process.env.DEMO_PASSWORD;
    if (!seedPassword || seedPassword.length < 10) {
      throw new Error(
        'SEED_PASSWORD (or DEMO_PASSWORD) must be set in .env and be at least 10 characters',
      );
    }
  }

  const uploadDriver = process.env.UPLOAD_DRIVER === 'database' ? 'database' : 'local';
  const uploadDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads');
  if (uploadDriver === 'local') {
    const resumeDir = path.join(uploadDir, 'resumes');
    fs.mkdirSync(resumeDir, { recursive: true });
  }

  // Clear existing data safely in dependency order if re-seeding? No: upsert or skip if already seeded!
  // Let's make seed truly idempotent: check if companies already exist; if yes, ensure roles exist and return cleanly.
  await prisma.role.upsert({
    where: { code: 'ADMIN' },
    update: { label: 'Administrator' },
    create: { code: 'ADMIN', label: 'Administrator' },
  });
  await prisma.role.upsert({
    where: { code: 'HR' },
    update: { label: 'HR Recruiter' },
    create: { code: 'HR', label: 'HR Recruiter' },
  });
  await prisma.role.upsert({
    where: { code: 'CANDIDATE' },
    update: { label: 'Candidate' },
    create: { code: 'CANDIDATE', label: 'Candidate' },
  });

  const [existingCompanies, existingDemoUsers] = await Promise.all([
    prisma.company.count(),
    prisma.user.count({
      where: {
        email: {
          in: [
            'admin@tidewell.example.com',
            'hr1@tidewell.example.com',
            'candidate1@example.com',
          ],
        },
      },
    }),
  ]);
  if (existingCompanies >= 2 || existingDemoUsers > 0) {
    console.warn('Seed data already present (existing demo users found); skipping duplicate seed.');
    return;
  }

  const passwordHash = await argon2.hash(seedPassword, { type: argon2.argon2id });

  const tidewell = await prisma.company.create({
    data: {
      name: 'Tidewell Labs',
      slug: 'tidewell-labs',
      timeZone: 'Asia/Kolkata',
      currency: 'INR',
    },
  });

  const marigold = await prisma.company.create({
    data: {
      name: 'Marigold Freight',
      slug: 'marigold-freight',
      timeZone: 'Asia/Kolkata',
      currency: 'INR',
    },
  });

  // Staff accounts
  const twAdmin = await prisma.user.create({
    data: {
      email: 'admin@tidewell.example.com',
      passwordHash,
      fullName: 'Nandini Rao',
      roleCode: 'ADMIN',
      companyId: tidewell.id,
      emailVerifiedAt: new Date(),
    },
  });
  const twHr1 = await prisma.user.create({
    data: {
      email: 'hr1@tidewell.example.com',
      passwordHash,
      fullName: 'Raghav Menon',
      roleCode: 'HR',
      companyId: tidewell.id,
      emailVerifiedAt: new Date(),
    },
  });
  const twHr2 = await prisma.user.create({
    data: {
      email: 'hr2@tidewell.example.com',
      passwordHash,
      fullName: 'Simran Kaur',
      roleCode: 'HR',
      companyId: tidewell.id,
      emailVerifiedAt: new Date(),
    },
  });

  const mfAdmin = await prisma.user.create({
    data: {
      email: 'admin@marigold.example.com',
      passwordHash,
      fullName: 'Harishankar Nair',
      roleCode: 'ADMIN',
      companyId: marigold.id,
      emailVerifiedAt: new Date(),
    },
  });
  const mfHr1 = await prisma.user.create({
    data: {
      email: 'hr1@marigold.example.com',
      passwordHash,
      fullName: 'Deepa Kulkarni',
      roleCode: 'HR',
      companyId: marigold.id,
      emailVerifiedAt: new Date(),
    },
  });
  const mfHr2 = await prisma.user.create({
    data: {
      email: 'hr2@marigold.example.com',
      passwordHash,
      fullName: 'Vivek Joshi',
      roleCode: 'HR',
      companyId: marigold.id,
      emailVerifiedAt: new Date(),
    },
  });

  // Offer templates
  const twTemplateApproved = await prisma.offerTemplate.create({
    data: {
      companyId: tidewell.id,
      name: 'Standard Engineering Offer',
      body: [
        'Dear {{candidate_name}},',
        '',
        'We are pleased to offer you the position of {{job_title}} at {{company_name}}.',
        'Your annual compensation will be {{currency}} {{salary}}, with a start date of {{start_date}}.',
        '',
        'Offer issued on {{offer_date}}.',
      ].join('\n'),
      status: OfferTemplateStatus.APPROVED,
      createdBy: twHr1.id,
      approvedBy: twAdmin.id,
      approvedAt: daysAgo(45),
    },
  });

  await prisma.offerTemplate.create({
    data: {
      companyId: tidewell.id,
      name: 'Internship Stipend Offer (Draft)',
      body: 'Dear {{candidate_name}}, we offer you {{job_title}} at {{company_name}} for {{currency}} {{salary}} starting {{start_date}} ({{offer_date}}).',
      status: OfferTemplateStatus.DRAFT,
      createdBy: twHr2.id,
    },
  });

  const mfTemplateApproved = await prisma.offerTemplate.create({
    data: {
      companyId: marigold.id,
      name: 'Operations Full-Time Offer',
      body: [
        'Dear {{candidate_name}},',
        '',
        'Welcome to {{company_name}} as {{job_title}}.',
        'Compensation: {{currency}} {{salary}} per year. Joining date: {{start_date}}.',
        'Date: {{offer_date}}.',
      ].join('\n'),
      status: OfferTemplateStatus.APPROVED,
      createdBy: mfHr1.id,
      approvedBy: mfAdmin.id,
      approvedAt: daysAgo(40),
    },
  });

  // 30 Candidates + Profiles + Sample PDF Resumes
  const candidateUsers: Array<{ id: string; email: string; fullName: string; resumeId: string }> = [];
  for (let i = 0; i < CANDIDATES.length; i++) {
    const c = CANDIDATES[i]!;
    const email = `candidate${i + 1}@example.com`;
    const phone = `+91-9800000${String(i + 10).padStart(3, '0')}`;
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName: c.name,
        roleCode: 'CANDIDATE',
        companyId: null,
        emailVerifiedAt: new Date(),
        candidateProfile: {
          create: {
            phone,
            city: c.city,
            headline: c.headline,
            yearsExperience: c.years,
            skills: c.skills,
          },
        },
      },
    });

    const pdfBuf = buildSamplePdfBuffer(c.name, email, phone, c.headline, c.skills);
    const storageKey = `resumes/seed-${user.id}.pdf`;
    if (uploadDriver === 'database') {
      await prisma.storedFile.upsert({
        where: { storageKey },
        update: { mimeType: 'application/pdf', sizeBytes: pdfBuf.length, data: pdfBuf },
        create: { storageKey, mimeType: 'application/pdf', sizeBytes: pdfBuf.length, data: pdfBuf },
      });
    } else {
      fs.writeFileSync(path.join(uploadDir, storageKey), pdfBuf);
    }
    const sha256 = crypto.createHash('sha256').update(pdfBuf).digest('hex');

    const resume = await prisma.resume.create({
      data: {
        candidateId: user.id,
        storageKey,
        originalName: `${c.name.toLowerCase().replace(/\s+/g, '-')}-resume.pdf`,
        mimeType: 'application/pdf',
        sizeBytes: pdfBuf.length,
        sha256,
        label: 'Primary resume',
        isDefault: true,
      },
    });

    candidateUsers.push({ id: user.id, email: user.email, fullName: user.fullName, resumeId: resume.id });
  }

  // 10 Jobs across all statuses
  const jobSpecs = [
    { companyId: tidewell.id, createdBy: twHr1.id, slug: 'senior-backend-engineer-tidewell', title: 'Senior Backend Engineer', department: 'Engineering', location: 'Bengaluru', workMode: WorkMode.HYBRID, employmentType: EmploymentType.FULL_TIME, skills: ['Node.js', 'TypeScript', 'PostgreSQL', 'REST APIs', 'Docker'], minExperienceYears: 4, salaryMin: 1800000, salaryMax: 2400000, openingsCount: 2, status: JobStatus.PUBLISHED, publishedAt: daysAgo(60) },
    { companyId: tidewell.id, createdBy: twHr1.id, slug: 'frontend-engineer-react-tidewell', title: 'Frontend Engineer (React)', department: 'Engineering', location: 'Bengaluru', workMode: WorkMode.HYBRID, employmentType: EmploymentType.FULL_TIME, skills: ['React', 'TypeScript', 'CSS', 'Accessibility', 'Tailwind CSS'], minExperienceYears: 2, salaryMin: 1200000, salaryMax: 1600000, openingsCount: 2, status: JobStatus.PUBLISHED, publishedAt: daysAgo(45), closingAt: daysFromNow(4) },
    { companyId: tidewell.id, createdBy: twHr2.id, slug: 'qa-automation-engineer-tidewell', title: 'QA Automation Engineer', department: 'Quality', location: 'Hyderabad', workMode: WorkMode.REMOTE, employmentType: EmploymentType.FULL_TIME, skills: ['Playwright', 'TypeScript', 'API Testing', 'CI/CD', 'SQL'], minExperienceYears: 3, salaryMin: 1000000, salaryMax: 1400000, openingsCount: 1, status: JobStatus.PUBLISHED, publishedAt: daysAgo(30) },
    { companyId: tidewell.id, createdBy: twHr2.id, slug: 'product-designer-tidewell', title: 'Product Designer', department: 'Design', location: 'Bengaluru', workMode: WorkMode.ONSITE, employmentType: EmploymentType.FULL_TIME, skills: ['Figma', 'Design Systems', 'User Research', 'WCAG'], minExperienceYears: 3, salaryMin: 1400000, salaryMax: 1900000, openingsCount: 1, status: JobStatus.CLOSED, publishedAt: daysAgo(85), closedAt: daysAgo(10) },
    { companyId: tidewell.id, createdBy: twHr1.id, slug: 'security-engineer-intern-tidewell', title: 'Security Engineering Intern', department: 'Security', location: 'Bengaluru', workMode: WorkMode.HYBRID, employmentType: EmploymentType.INTERNSHIP, skills: ['AppSec', 'OWASP', 'Node.js', 'Git'], minExperienceYears: 0, salaryMin: 300000, salaryMax: 420000, openingsCount: 1, status: JobStatus.DRAFT },
    { companyId: tidewell.id, createdBy: twHr1.id, slug: 'data-analyst-archived-tidewell', title: 'Junior Data Analyst', department: 'Analytics', location: 'Chennai', workMode: WorkMode.REMOTE, employmentType: EmploymentType.FULL_TIME, skills: ['SQL', 'Python', 'Statistics', 'Reporting'], minExperienceYears: 1, salaryMin: 700000, salaryMax: 900000, openingsCount: 1, status: JobStatus.ARCHIVED, publishedAt: daysAgo(90), closedAt: daysAgo(30), archivedAt: daysAgo(20) },
    { companyId: marigold.id, createdBy: mfHr1.id, slug: 'operations-coordinator-marigold', title: 'Operations Coordinator', department: 'Operations', location: 'Mumbai', workMode: WorkMode.ONSITE, employmentType: EmploymentType.FULL_TIME, skills: ['Logistics', 'Fleet Planning', 'Dispatch', 'Excel', 'SQL'], minExperienceYears: 2, salaryMin: 600000, salaryMax: 850000, openingsCount: 3, status: JobStatus.PUBLISHED, publishedAt: daysAgo(55) },
    { companyId: marigold.id, createdBy: mfHr1.id, slug: 'supply-chain-analyst-marigold', title: 'Supply Chain Analyst', department: 'Analytics', location: 'Chennai', workMode: WorkMode.HYBRID, employmentType: EmploymentType.FULL_TIME, skills: ['SQL', 'Forecasting', 'Inventory', 'Excel', 'ERP'], minExperienceYears: 3, salaryMin: 900000, salaryMax: 1200000, openingsCount: 1, status: JobStatus.PUBLISHED, publishedAt: daysAgo(40), closingAt: daysFromNow(5) },
    { companyId: marigold.id, createdBy: mfHr2.id, slug: 'fleet-dispatch-lead-marigold', title: 'Fleet Dispatch Lead', department: 'Operations', location: 'Delhi', workMode: WorkMode.ONSITE, employmentType: EmploymentType.CONTRACT, skills: ['Dispatch', 'Route Optimization', 'Compliance', 'Freight'], minExperienceYears: 4, salaryMin: 800000, salaryMax: 1000000, openingsCount: 1, status: JobStatus.CLOSED, publishedAt: daysAgo(75), closedAt: daysAgo(15) },
    { companyId: marigold.id, createdBy: mfHr2.id, slug: 'warehouse-supervisor-marigold', title: 'Warehouse Supervisor', department: 'Logistics', location: 'Pune', workMode: WorkMode.ONSITE, employmentType: EmploymentType.FULL_TIME, skills: ['Inventory Control', 'Safety', 'Shift Planning', 'ERP'], minExperienceYears: 3, salaryMin: 550000, salaryMax: 750000, openingsCount: 2, status: JobStatus.DRAFT },
  ];

  const jobs = [];
  for (const spec of jobSpecs) {
    const job = await prisma.job.create({
      data: {
        ...spec,
        salaryCurrency: 'INR',
        description: `${spec.title} in ${spec.department} at ${spec.location}. Work mode: ${spec.workMode.toLowerCase()}.`,
        requirements: `Relevant experience in ${spec.department}, strong communication, and problem-solving skills.`,
      },
    });
    jobs.push(job);
  }

  // Seed saved job closing soon for Candidate 1 (without touching privacy-by-default photo/links)
  await prisma.savedJob.create({
    data: {
      candidateId: candidateUsers[0]!.id,
      jobId: jobs[1]!.id,
    },
  });

  // ~60 Applications across all stages with valid history, interviews, offers, onboarding
  // Eligible jobs for applications: published or closed (and archived job only has final-stage apps!)
  const twPubJobs = [jobs[0]!, jobs[1]!, jobs[2]!, jobs[3]!]; // indices 0,1,2 PUBLISHED; 3 CLOSED
  const twArchivedJob = jobs[5]!;
  const mfPubJobs = [jobs[6]!, jobs[7]!, jobs[8]!]; // indices 6,7 PUBLISHED; 8 CLOSED

  const stageRotation: ApplicationStatus[] = [
    ApplicationStatus.APPLIED,
    ApplicationStatus.SCREENING,
    ApplicationStatus.INTERVIEW,
    ApplicationStatus.SELECTED,
    ApplicationStatus.OFFERED,
    ApplicationStatus.HIRED,
    ApplicationStatus.REJECTED,
    ApplicationStatus.WITHDRAWN,
  ];

  let appCounter = 0;
  for (let cIdx = 0; cIdx < candidateUsers.length; cIdx++) {
    const cand = candidateUsers[cIdx]!;
    // Give each candidate 2 applications across different jobs -> 60 total
    const assignedJobs = [
      twPubJobs[cIdx % twPubJobs.length]!,
      mfPubJobs[cIdx % mfPubJobs.length]!,
    ];

    for (let jIdx = 0; jIdx < assignedJobs.length; jIdx++) {
      const job = assignedJobs[jIdx]!;
      const isTidewell = job.companyId === tidewell.id;
      const hrActor = isTidewell ? twHr1 : mfHr1;
      const template = isTidewell ? twTemplateApproved : mfTemplateApproved;
      const targetStage = stageRotation[(cIdx + jIdx * 3) % stageRotation.length]!;
      appCounter++;

      const submittedAt = daysAgo(50 - (appCounter % 40), 9);
      const isStale = targetStage === ApplicationStatus.SCREENING && appCounter % 8 === 1;
      const lastChangeAt = isStale ? daysAgo(12, 11) : daysAgo(Math.max(1, 45 - (appCounter % 40)), 14);

      await prisma.applicationStart.create({
        data: {
          jobId: job.id,
          candidateId: cand.id,
          startedAt: new Date(submittedAt.getTime() - 15 * 60 * 1000),
          completedAt: submittedAt,
        },
      });

      const app = await prisma.application.create({
        data: {
          jobId: job.id,
          candidateId: cand.id,
          resumeId: cand.resumeId,
          coverNote: `Interested in the ${job.title} role.`,
          status: targetStage,
          version: 1,
          submittedAt,
          statusChangedAt: lastChangeAt,
        },
      });

      // Build valid history chain up to targetStage
      const chain: Array<{ from: ApplicationStatus | null; to: ApplicationStatus; by: string; reason: string | null; at: Date }> = [
        { from: null, to: ApplicationStatus.APPLIED, by: cand.id, reason: null, at: submittedAt },
      ];

      if (targetStage === ApplicationStatus.SCREENING) {
        chain.push({ from: ApplicationStatus.APPLIED, to: ApplicationStatus.SCREENING, by: hrActor.id, reason: null, at: lastChangeAt });
      } else if (targetStage === ApplicationStatus.INTERVIEW) {
        chain.push({ from: ApplicationStatus.APPLIED, to: ApplicationStatus.SCREENING, by: hrActor.id, reason: null, at: new Date(submittedAt.getTime() + 86400000) });
        chain.push({ from: ApplicationStatus.SCREENING, to: ApplicationStatus.INTERVIEW, by: hrActor.id, reason: null, at: lastChangeAt });
      } else if (
        targetStage === ApplicationStatus.SELECTED ||
        targetStage === ApplicationStatus.OFFERED ||
        targetStage === ApplicationStatus.HIRED
      ) {
        chain.push({ from: ApplicationStatus.APPLIED, to: ApplicationStatus.SCREENING, by: hrActor.id, reason: null, at: new Date(submittedAt.getTime() + 86400000) });
        chain.push({ from: ApplicationStatus.SCREENING, to: ApplicationStatus.INTERVIEW, by: hrActor.id, reason: null, at: new Date(submittedAt.getTime() + 2 * 86400000) });
        chain.push({ from: ApplicationStatus.INTERVIEW, to: ApplicationStatus.SELECTED, by: hrActor.id, reason: null, at: new Date(submittedAt.getTime() + 4 * 86400000) });
        if (targetStage === ApplicationStatus.OFFERED || targetStage === ApplicationStatus.HIRED) {
          chain.push({ from: ApplicationStatus.SELECTED, to: ApplicationStatus.OFFERED, by: hrActor.id, reason: null, at: new Date(submittedAt.getTime() + 5 * 86400000) });
        }
        if (targetStage === ApplicationStatus.HIRED) {
          chain.push({ from: ApplicationStatus.OFFERED, to: ApplicationStatus.HIRED, by: cand.id, reason: null, at: lastChangeAt });
        }
      } else if (targetStage === ApplicationStatus.REJECTED) {
        chain.push({ from: ApplicationStatus.APPLIED, to: ApplicationStatus.REJECTED, by: hrActor.id, reason: 'Role requirements matched other candidates more closely', at: lastChangeAt });
      } else if (targetStage === ApplicationStatus.WITHDRAWN) {
        chain.push({ from: ApplicationStatus.APPLIED, to: ApplicationStatus.WITHDRAWN, by: cand.id, reason: 'Candidate withdrew application', at: lastChangeAt });
      }

      for (const h of chain) {
        await prisma.applicationStatusHistory.create({
          data: {
            applicationId: app.id,
            fromStatus: h.from,
            toStatus: h.to,
            changedBy: h.by,
            reason: h.reason,
            createdAt: h.at,
          },
        });
      }

      // Interviews for INTERVIEW, SELECTED, OFFERED, HIRED
      if (targetStage === ApplicationStatus.INTERVIEW) {
        const isPastMissingFeedback = appCounter % 2 === 0;
        const startsAt = isPastMissingFeedback ? daysAgo(2, 11) : daysFromNow(3, 11);
        const endsAt = new Date(startsAt.getTime() + 45 * 60 * 1000);
        await prisma.interview.create({
          data: {
            applicationId: app.id,
            title: `${job.title} Technical Interview`,
            type: InterviewType.VIDEO,
            startsAt,
            endsAt,
            timeZone: 'Asia/Kolkata',
            locationOrLink: 'https://meet.example.com/ats-room',
            status: isPastMissingFeedback ? InterviewStatus.COMPLETED : InterviewStatus.SCHEDULED,
            createdBy: hrActor.id,
            participants: { create: [{ userId: hrActor.id }] },
          },
        });
      }

      if (
        targetStage === ApplicationStatus.SELECTED ||
        targetStage === ApplicationStatus.OFFERED ||
        targetStage === ApplicationStatus.HIRED
      ) {
        const ivStart = daysAgo(15, 11);
        const ivEnd = new Date(ivStart.getTime() + 45 * 60 * 1000);
        await prisma.interview.create({
          data: {
            applicationId: app.id,
            title: `${job.title} Panel Interview`,
            type: InterviewType.VIDEO,
            startsAt: ivStart,
            endsAt: ivEnd,
            timeZone: 'Asia/Kolkata',
            locationOrLink: 'https://meet.example.com/ats-panel',
            status: InterviewStatus.COMPLETED,
            createdBy: hrActor.id,
            participants: { create: [{ userId: hrActor.id }] },
            feedback: {
              create: {
                authorId: hrActor.id,
                rating: 4,
                recommendation: Recommendation.YES,
                notes: 'Strong technical depth and clear communication.',
              },
            },
          },
        });
      }

      if (targetStage === ApplicationStatus.OFFERED) {
        await prisma.offer.create({
          data: {
            applicationId: app.id,
            templateId: template.id,
            salary: job.salaryMin ?? 1000000,
            currency: 'INR',
            startDate: daysFromNow(30),
            status: OfferStatus.ISSUED,
            letterSnapshot: `Offer for ${cand.fullName} — ${job.title}`,
            issuedBy: hrActor.id,
            issuedAt: lastChangeAt,
          },
        });
      }

      if (targetStage === ApplicationStatus.HIRED) {
        await prisma.offer.create({
          data: {
            applicationId: app.id,
            templateId: template.id,
            salary: job.salaryMax ?? 1400000,
            currency: 'INR',
            startDate: daysFromNow(14),
            status: OfferStatus.ACCEPTED,
            letterSnapshot: `Accepted offer for ${cand.fullName} — ${job.title}`,
            issuedBy: hrActor.id,
            issuedAt: new Date(lastChangeAt.getTime() - 2 * 86400000),
            respondedAt: lastChangeAt,
          },
        });
        await prisma.onboardingTask.createMany({
          data: [
            { applicationId: app.id, title: 'Confirm joining date', ownerType: OnboardingOwnerType.CANDIDATE, dueDate: daysFromNow(7), status: OnboardingTaskStatus.DONE, completedAt: daysAgo(1) },
            { applicationId: app.id, title: 'Read the company handbook', ownerType: OnboardingOwnerType.CANDIDATE, dueDate: daysFromNow(10), status: OnboardingTaskStatus.PENDING },
            { applicationId: app.id, title: 'Prepare accounts and laptop', ownerType: OnboardingOwnerType.HR, dueDate: daysFromNow(12), status: OnboardingTaskStatus.PENDING },
            { applicationId: app.id, title: 'Assign a buddy', ownerType: OnboardingOwnerType.HR, dueDate: daysFromNow(13), status: OnboardingTaskStatus.PENDING },
          ],
        });
      }
    }
  }

  // One final-status application on archived job for analytics coverage
  const archivedCand = candidateUsers[0]!;
  const archivedSubAt = daysAgo(40);
  const archivedApp = await prisma.application.create({
    data: {
      jobId: twArchivedJob.id,
      candidateId: archivedCand.id,
      resumeId: archivedCand.resumeId,
      status: ApplicationStatus.REJECTED,
      submittedAt: archivedSubAt,
      statusChangedAt: daysAgo(32),
    },
  });
  await prisma.applicationStatusHistory.createMany({
    data: [
      { applicationId: archivedApp.id, fromStatus: null, toStatus: ApplicationStatus.APPLIED, changedBy: archivedCand.id, createdAt: archivedSubAt },
      { applicationId: archivedApp.id, fromStatus: ApplicationStatus.APPLIED, toStatus: ApplicationStatus.REJECTED, changedBy: twHr1.id, reason: 'Position filled', createdAt: daysAgo(32) },
    ],
  });

  // Notifications (simulated and failed examples)
  await prisma.notification.createMany({
    data: [
      {
        companyId: tidewell.id,
        recipientUserId: candidateUsers[0]!.id,
        eventType: 'APPLICATION_RECEIVED',
        toEmail: candidateUsers[0]!.email,
        subject: 'Application received: Senior Backend Engineer',
        body: 'Thank you for applying to Tidewell Labs.',
        status: NotificationStatus.SIMULATED,
        attempts: 1,
        sentAt: daysAgo(3),
        idempotencyKey: `seed-notif-1-${tidewell.id}`,
      },
      {
        companyId: tidewell.id,
        recipientUserId: candidateUsers[1]!.id,
        eventType: 'INTERVIEW_SCHEDULED',
        toEmail: candidateUsers[1]!.email,
        subject: 'Interview scheduled at Tidewell Labs',
        body: 'Your interview is scheduled.',
        status: NotificationStatus.FAILED,
        attempts: 3,
        lastError: 'Simulated transient SMTP timeout for retry testing',
        idempotencyKey: `seed-notif-2-${tidewell.id}`,
      },
      {
        companyId: marigold.id,
        recipientUserId: candidateUsers[2]!.id,
        eventType: 'OFFER_ISSUED',
        toEmail: candidateUsers[2]!.email,
        subject: 'Offer letter from Marigold Freight',
        body: 'Please review your offer letter.',
        status: NotificationStatus.SIMULATED,
        attempts: 1,
        sentAt: daysAgo(2),
        idempotencyKey: `seed-notif-3-${marigold.id}`,
      },
    ],
  });

  // Initial activity logs
  await prisma.activityLog.createMany({
    data: [
      { companyId: tidewell.id, actorId: twAdmin.id, action: 'TEMPLATE_APPROVED', entityType: 'offer_template', entityId: twTemplateApproved.id, details: { name: twTemplateApproved.name } },
      { companyId: tidewell.id, actorId: twHr1.id, action: 'JOB_PUBLISHED', entityType: 'job', entityId: jobs[0]!.id, details: { title: jobs[0]!.title } },
      { companyId: marigold.id, actorId: mfAdmin.id, action: 'TEMPLATE_APPROVED', entityType: 'offer_template', entityId: mfTemplateApproved.id, details: { name: mfTemplateApproved.name } },
      { companyId: marigold.id, actorId: mfHr1.id, action: 'JOB_PUBLISHED', entityType: 'job', entityId: jobs[6]!.id, details: { title: jobs[6]!.title } },
    ],
  });

  // Sample saved job alert & initial in-app notifications for candidate 1 & HR 1
  await prisma.jobAlert.create({
    data: {
      userId: candidateUsers[0]!.id,
      label: 'TypeScript Engineering Roles',
      department: 'Engineering',
      skills: ['TypeScript', 'Node.js'],
      isActive: true,
    },
  });

  await prisma.inAppNotification.createMany({
    data: [
      {
        userId: candidateUsers[0]!.id,
        kind: 'APPLICATION',
        title: 'Application submitted: Senior Backend Engineer',
        detail: 'Tidewell Labs received your application and resume.',
        href: '/candidate/applications',
      },
      {
        userId: twHr1.id,
        kind: 'SYSTEM',
        title: 'Pending reviews in Hiring Pipeline',
        detail: 'Active applicants await initial screening at Tidewell Labs.',
        href: '/hr/pipeline',
      },
    ],
  });

  console.warn('Seed completed: 2 companies, 6 staff, 30 candidates, 10 jobs, 61 applications.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
