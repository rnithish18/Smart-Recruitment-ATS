import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Controller, useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createJobSchema, type CreateJobInput } from '@ats/shared';
import { Checkbox } from '../components/ui/Checkbox';
import { FileUpload } from '../components/ui/FileUpload';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { RuntimeProvider } from '../context/RuntimeContext';

function JobFormHarness({
  onValidSubmit,
  onDirtyChange,
}: {
  onValidSubmit: (data: CreateJobInput) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty, dirtyFields },
  } = useForm<z.input<typeof createJobSchema>, unknown, CreateJobInput>({
    resolver: zodResolver(createJobSchema),
    defaultValues: {
      title: '',
      department: '',
      location: '',
      workMode: 'HYBRID',
      employmentType: 'FULL_TIME',
      description: '',
      requirements: '',
      skills: [],
      minExperienceYears: '',
      salaryMin: '',
      salaryMax: '',
      salaryCurrency: 'INR',
      openingsCount: 1,
      closingAt: '',
    },
  });

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  return (
    <form noValidate onSubmit={handleSubmit(onValidSubmit)}>
      <span data-testid="dirty-flag">{isDirty ? 'dirty' : 'clean'}</span>
      <span data-testid="dirty-fields">{JSON.stringify(dirtyFields)}</span>
      <Input label="Job title" error={errors.title?.message} {...register('title')} />
      <Input label="Department" error={errors.department?.message} {...register('department')} />
      <Input label="Location" error={errors.location?.message} {...register('location')} />
      <Controller
        control={control}
        name="workMode"
        render={({ field }) => (
          <Select
            ref={field.ref}
            label="Work mode"
            value={field.value}
            onValueChange={field.onChange}
            error={errors.workMode?.message}
            options={[
              { value: 'ONSITE', label: 'Onsite' },
              { value: 'HYBRID', label: 'Hybrid' },
              { value: 'REMOTE', label: 'Remote' },
            ]}
          />
        )}
      />
      <Controller
        control={control}
        name="employmentType"
        render={({ field }) => (
          <Select
            ref={field.ref}
            label="Employment type"
            value={field.value}
            onValueChange={field.onChange}
            error={errors.employmentType?.message}
            options={[
              { value: 'FULL_TIME', label: 'Full-time' },
              { value: 'CONTRACT', label: 'Contract' },
            ]}
          />
        )}
      />
      <Input
        label="Openings"
        type="number"
        error={errors.openingsCount?.message}
        {...register('openingsCount')}
      />
      <Input
        label="Minimum experience"
        type="number"
        error={errors.minExperienceYears?.message}
        {...register('minExperienceYears')}
      />
      <Input
        label="Minimum salary"
        type="number"
        error={errors.salaryMin?.message}
        {...register('salaryMin')}
      />
      <Input
        label="Maximum salary"
        type="number"
        error={errors.salaryMax?.message}
        {...register('salaryMax')}
      />
      <Input
        label="Currency"
        error={errors.salaryCurrency?.message}
        {...register('salaryCurrency')}
      />
      <Input
        label="Deadline"
        type="date"
        error={errors.closingAt?.message}
        {...register('closingAt')}
      />
      <Input
        label="Role description"
        error={errors.description?.message}
        {...register('description')}
      />
      <Input
        label="Requirements"
        error={errors.requirements?.message}
        {...register('requirements')}
      />
      <button type="submit">Save</button>
      <button type="button" onClick={() => reset()}>
        Reset
      </button>
    </form>
  );
}

describe('react-hook-form + @hookform/resolvers Zod 4 parity', () => {
  it('preserves defaultValues, dirty-state warnings, coerced numbers, dates, and optional empty strings', async () => {
    const submitted: CreateJobInput[] = [];
    const dirtyHistory: boolean[] = [];

    render(
      <JobFormHarness
        onValidSubmit={(data) => submitted.push(data)}
        onDirtyChange={(dirty) => dirtyHistory.push(dirty)}
      />,
    );

    expect(screen.getByTestId('dirty-flag')).toHaveTextContent('clean');
    expect((screen.getByLabelText('Currency') as HTMLInputElement).value).toBe('INR');
    expect((screen.getByLabelText('Openings') as HTMLInputElement).value).toBe('1');
    expect((screen.getByLabelText('Deadline') as HTMLInputElement).value).toBe('');

    // Modifying a field transitions to dirty and activates beforeunload prevention
    fireEvent.change(screen.getByLabelText('Job title'), {
      target: { value: 'Staff Backend Engineer' },
    });
    expect(screen.getByTestId('dirty-flag')).toHaveTextContent('dirty');

    const beforeUnloadDirty = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    window.dispatchEvent(beforeUnloadDirty);
    expect(beforeUnloadDirty.defaultPrevented).toBe(true);

    // Fill remaining required fields, leave optional number/currency/date empty or valid strings
    fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'Engineering' } });
    fireEvent.change(screen.getByLabelText('Location'), { target: { value: 'Bengaluru' } });
    fireEvent.change(screen.getByLabelText('Openings'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Minimum experience'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Currency'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Deadline'), { target: { value: '2027-08-15' } });
    fireEvent.change(screen.getByLabelText('Role description'), {
      target: { value: 'Build resilient APIs and accessible recruiting experiences.' },
    });
    fireEvent.change(screen.getByLabelText('Requirements'), {
      target: { value: '4+ years TypeScript experience.' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(submitted).toHaveLength(1));
    expect(submitted[0]).toMatchObject({
      title: 'Staff Backend Engineer',
      department: 'Engineering',
      location: 'Bengaluru',
      workMode: 'HYBRID',
      employmentType: 'FULL_TIME',
      openingsCount: 4,
      minExperienceYears: null,
      salaryCurrency: null,
      closingAt: '2027-08-15T23:59:59.000Z',
    });

    // Reset with initial clean values restores clean state and clears beforeunload prevention
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(screen.getByTestId('dirty-flag')).toHaveTextContent('clean'));

    const beforeUnloadClean = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    window.dispatchEvent(beforeUnloadClean);
    expect(beforeUnloadClean.defaultPrevented).toBe(false);
  });

  it('focuses the first invalid registered input and associates errors via aria-describedby', async () => {
    const onValidSubmit = vi.fn();
    render(<JobFormHarness onValidSubmit={onValidSubmit} />);

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    const titleInput = screen.getByLabelText('Job title');
    await waitFor(() => {
      expect(screen.getByText('Enter a job title')).toBeInTheDocument();
      expect(document.activeElement).toBe(titleInput);
    });
    expect(titleInput).toHaveAttribute('aria-invalid', 'true');
    const describedById = titleInput.getAttribute('aria-describedby');
    expect(describedById).toBeTruthy();
    expect(document.getElementById(describedById!)).toHaveTextContent('Enter a job title');
    expect(onValidSubmit).not.toHaveBeenCalled();
  });

  it('preserves accessible error linkage on FileUpload, Select, and Checkbox UI primitives', () => {
    const selected: File[] = [];
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <RuntimeProvider>
          <div>
            <FileUpload
              label="Upload resume"
              error="Only PDF or DOCX files are supported"
              onFileSelect={(f) => selected.push(f)}
            />
            <Select
              label="Work mode"
              value="HYBRID"
              onValueChange={() => undefined}
              error="Select a valid work mode"
              options={[{ value: 'HYBRID', label: 'Hybrid' }]}
            />
            <Checkbox
              label=""
              aria-label="Accept notice"
              checked={false}
              onCheckedChange={() => undefined}
              aria-invalid
              aria-describedby="consent-err"
            />
            <p id="consent-err" role="alert">
              Accept the privacy notice to create an account
            </p>
          </div>
        </RuntimeProvider>
      </QueryClientProvider>,
    );

    const fileInput = screen.getByLabelText('Upload resume') as HTMLInputElement;
    expect(fileInput).toHaveAttribute('aria-invalid', 'true');
    expect(document.getElementById(fileInput.getAttribute('aria-describedby')!)).toHaveTextContent(
      'Only PDF or DOCX files are supported',
    );
    const pdfFile = new File(['%PDF-1.4\n%%EOF'], 'resume.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });
    expect(selected).toHaveLength(1);
    expect(selected[0]?.name).toBe('resume.pdf');

    const selectTrigger = screen.getByRole('combobox', { name: 'Work mode' });
    expect(selectTrigger).toHaveAttribute('aria-invalid', 'true');
    expect(document.getElementById(selectTrigger.getAttribute('aria-describedby')!)).toHaveTextContent(
      'Select a valid work mode',
    );

    const checkbox = screen.getByRole('checkbox', { name: 'Accept notice' });
    expect(checkbox).toHaveAttribute('aria-invalid', 'true');
    expect(checkbox).toHaveAttribute('aria-describedby', 'consent-err');
  });
});
