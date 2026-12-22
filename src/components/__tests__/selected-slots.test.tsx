import { fireEvent, render, screen } from '@testing-library/react';
import SelectedSlots from '../common/selected-slots';

it('件数が多いときも未選択の時間を除いて日時順に一覧で確認できる', () => {
  const slots = [20, 18, 17, 16, 15, 14, 13].map((hour) => ({
    date: new Date(2027, 0, 23),
    startTime: `${hour}:00`,
    endTime: `${hour + 1}:00`,
  }));
  render(<SelectedSlots slots={slots} />);
  expect(screen.getByText('13:00〜14:00')).not.toBeVisible();
  fireEvent.click(screen.getByText(/1日分の詳細/));
  expect(screen.getByText('13:00〜14:00')).toBeVisible();
  expect(screen.getByLabelText('選択した日時')).toHaveAttribute('tabindex', '0');
  expect(screen.getByLabelText('選択した日時').textContent).toMatch(/13:00.*20:00/);
  expect(screen.getByText('20:00〜21:00')).toBeVisible();
  expect(screen.queryByText('19:00〜20:00')).not.toBeInTheDocument();
});
