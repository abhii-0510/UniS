// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { RiskCategoryBadge } from '../shared/ai/RiskCategoryBadge'

describe('UniS Phase 4 AI UI Components', () => {
  it('renders risk category labels and confidence tags cleanly', () => {
    const { rerender } = render(<RiskCategoryBadge category="CRITICAL" confidence="high" />)
    expect(screen.getByText('CRITICAL RISK')).toBeTruthy()
    expect(screen.getByText('high conf.')).toBeTruthy()

    rerender(<RiskCategoryBadge category="LOW" confidence="insufficient_data" />)
    expect(screen.getByText('LOW RISK')).toBeTruthy()
    expect(screen.getByText('Insufficient data')).toBeTruthy()
  })
})
