import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StageBadge } from './Badge';

describe('StageBadge', () => {
  it('renders readable text for application stages', () => {
    render(
      <div>
        <StageBadge status="APPLIED" />
        <StageBadge status="SCREENING" />
        <StageBadge status="INTERVIEW" />
        <StageBadge status="SELECTED" />
        <StageBadge status="OFFERED" />
        <StageBadge status="HIRED" />
        <StageBadge status="REJECTED" />
        <StageBadge status="WITHDRAWN" />
      </div>,
    );

    expect(screen.getByText('Applied')).toBeInTheDocument();
    expect(screen.getByText('Screening')).toBeInTheDocument();
    expect(screen.getByText('Interview')).toBeInTheDocument();
    expect(screen.getByText('Selected')).toBeInTheDocument();
    expect(screen.getByText('Offered')).toBeInTheDocument();
    expect(screen.getByText('Hired')).toBeInTheDocument();
    expect(screen.getByText('Rejected')).toBeInTheDocument();
    expect(screen.getByText('Withdrawn')).toBeInTheDocument();
  });
});
