import { DateFirstFinalization } from '@/components/date-first/manage';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import DateFirstAnswerEditor from '@/components/date-first/answer';
import DateFirstEventView from '@/components/date-first/event';
import DateFirstTimeGrid from '@/components/date-first/time-grid';
import {
  getDateFirstAnswer,
  getDateFirstComparison,
  getDateFirstDayDetails,
  saveDateFirst,
} from '@/lib/date-first-actions';
import type { DateFirstAnswer, DateFirstEvent } from '@/lib/date-first-schema';
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/components/event-history', () => ({ __esModule: true, default: () => null }));

jest.mock('@/lib/date-first-actions', () => ({
  saveDateFirst: jest.fn(),
  getDateFirstAnswer: jest.fn(),
  getDateFirstComparison: jest.fn(),
  getDateFirstDayDetails: jest.fn(),
}));
jest.mock('@/lib/event-history-actions', () => ({
  recordEventHistory: jest.fn().mockResolvedValue({ success: true }),
}));
const ids = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
];
const participant = '44444444-4444-4444-8444-444444444444';
const slots = ['55555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666'];
const data: DateFirstEvent = {
  event: {
    id: '77777777-7777-4777-8777-777777777777',
    title: '会食',
    description: null,
    token: 'public-token-123',
    stage: 'times',
    revision: '0',
    baseRanges: [[600, 1320]],
  },
  participants: [{ id: participant, name: '参加者' }],
  days: ids.map((id, i) => ({
    id,
    date: `2026-11-0${7 + i}`,
    confirmed: false,
    target: true,
    yes: 0,
    maybe: 1,
    no: 0,
    unanswered: 0,
  })),
  slots: slots.map((id, i) => ({
    id,
    dayId: ids[0],
    start: 600 + i * 30,
    end: 660 + i * 30,
    finalized: false,
    yes: 0,
    no: 0,
    unanswered: 1,
  })),
};
const answer: DateFirstAnswer = {
  id: participant,
  name: '参加者',
  dayRevision: '0',
  timeRevision: '0',
  days: [
    {
      id: ids[0],
      status: 'maybe',
      source: 'account',
      comment: '元のコメント',
      intervals: [[600, 660]],
    },
  ],
  times: [],
};
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(saveDateFirst).mockResolvedValue({
    success: false,
    code: 'retryable_error',
    message: '入力を保持しています',
  });
});
const continuePastUnanswered = () => {
  const warning = screen.queryByRole('dialog', { name: '未回答の日があります' });
  if (warning) fireEvent.click(within(warning).getByRole('button', { name: 'このまま確認' }));
};
const reviewAndSave = async () => {
  fireEvent.click(screen.getByLabelText(/利用規約/));
  fireEvent.click(screen.getByTestId('date-first-answer-review'));
  continuePastUnanswered();
  fireEvent.click(
    within(screen.getByRole('dialog', { name: '回答を保存する' })).getByRole('button', {
      name: 'この内容で保存',
    }),
  );
  await waitFor(() => expect(saveDateFirst).toHaveBeenCalled());
};
it('日付と記号の意味から回答を選び、同じボタンで未回答に戻せる', () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={null} kind="days" />);
  const day = within(screen.getByTestId(`day-answer-${ids[0]}`));
  const maybe = day.getByRole('button', { name: /11\/7.*△ 条件付きで参加可能/ });
  fireEvent.click(maybe);
  expect(maybe).toHaveAttribute('aria-pressed', 'true');
  expect(day.getByRole('group', { name: '参加可能な時間' })).toHaveAccessibleDescription(/任意/);
  fireEvent.click(maybe);
  expect(maybe).toHaveAttribute('aria-pressed', 'false');
  expect(day.queryByRole('group', { name: '参加可能な時間' })).not.toBeInTheDocument();
});

it('未入力の必須項目を表示し、修正する入力欄へフォーカスする', () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={null} kind="days" />);
  const review = screen.getByTestId('date-first-answer-review');
  expect(review).toBeEnabled();
  fireEvent.click(review);
  expect(screen.getByText('お名前を入力してください。')).toBeInTheDocument();
  expect(screen.getByText('利用規約への同意が必要です。')).toBeInTheDocument();
  expect(screen.getByTestId('date-first-answer-name')).toHaveFocus();
  fireEvent.change(screen.getByTestId('date-first-answer-name'), { target: { value: '参加者' } });
  fireEvent.click(review);
  expect(screen.getByLabelText(/利用規約/)).toHaveFocus();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('未回答の日付を確認して入力に戻るかプレビューへ進める', () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="days" />);
  fireEvent.click(screen.getByLabelText(/利用規約/));
  fireEvent.click(screen.getByTestId('date-first-answer-review'));
  const warning = within(screen.getByRole('dialog', { name: '未回答の日があります' }));
  expect(warning.getByText('2日が未回答です。このまま回答を確認しますか？')).toBeInTheDocument();
  expect(warning.getByText('2026/11/8(日)')).toBeInTheDocument();
  fireEvent.click(warning.getByRole('button', { name: '入力に戻る' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByTestId('date-first-answer-review'));
  continuePastUnanswered();
  expect(screen.getByRole('dialog', { name: '回答を保存する' })).toBeInTheDocument();
  expect(saveDateFirst).not.toHaveBeenCalled();
});

it('詳細時間では一つも回答していない対象日を知らせる', () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="times" />);
  fireEvent.click(screen.getByLabelText(/利用規約/));
  fireEvent.click(screen.getByTestId('date-first-answer-review'));
  expect(screen.getByRole('dialog', { name: '未回答の日があります' })).toHaveTextContent(
    '2026/11/7(土)',
  );
  fireEvent.click(screen.getByRole('button', { name: '入力に戻る' }));
  fireEvent.click(screen.getByTestId(`time-${slots[0]}-true`));
  fireEvent.click(screen.getByTestId('date-first-answer-review'));
  expect(screen.getByRole('dialog', { name: '回答を保存する' })).toBeInTheDocument();
});
it('表示の拡張だけでは回答を変更せず、当日0時から翌6時の境界で止める', () => {
  const change = jest.fn();
  render(<DateFirstTimeGrid id="grid" value={[]} baseRanges={[[0, 1440]]} onChange={change} />);
  expect(screen.getByRole('button', { name: '表示を1時間早める' })).toBeDisabled();
  expect(screen.getByRole('group', { name: '参加可能な時間' })).toHaveAccessibleDescription(
    '参加できる時間を選択（任意）',
  );
  for (let i = 0; i < 6; i++)
    fireEvent.click(screen.getByRole('button', { name: '表示を1時間後ろに延ばす' }));
  expect(screen.getByRole('button', { name: '翌5:00〜翌6:00' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '表示を1時間早める' })).toBeDisabled();
  expect(screen.getByRole('button', { name: '表示を1時間後ろに延ばす' })).toBeDisabled();
  expect(change).not.toHaveBeenCalled();
});

it('既存回答を変更せず確認しても、全未回答と表示しない', () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="days" />);
  fireEvent.click(screen.getByLabelText(/利用規約/));
  fireEvent.click(screen.getByTestId('date-first-answer-review'));
  continuePastUnanswered();
  expect(screen.getByRole('dialog')).toHaveTextContent('日付の回答は変更しません。');
  expect(screen.getByRole('dialog')).not.toHaveTextContent('日付はすべて未回答です。');
});

it('日付回答のプレビューで、日付・△・時間条件・コメントをまとめて確認できる', () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="days" />);
  fireEvent.click(screen.getByRole('button', { name: /のコメント（入力済み）/ }));
  fireEvent.change(screen.getByRole('textbox', { name: /のコメント/ }), {
    target: { value: '途中から参加' },
  });
  fireEvent.click(screen.getByLabelText(/利用規約/));
  fireEvent.click(screen.getByTestId('date-first-answer-review'));
  continuePastUnanswered();
  const modal = within(screen.getByRole('dialog', { name: '回答を保存する' }));
  expect(modal.getAllByText('2026/11/7(土)')).toHaveLength(1);
  expect(modal.getByRole('img', { name: '△' })).toBeInTheDocument();
  expect(modal.getByText('10:00〜11:00')).toBeInTheDocument();
  expect(modal.getByText('途中から参加')).toBeInTheDocument();
  fireEvent.click(modal.getByRole('button', { name: '入力に戻る' }));
  expect(screen.getByRole('textbox', { name: /のコメント/ })).toHaveValue('途中から参加');
});

it('詳細時間のプレビューは同じ日付を一度だけ示し、各時間の回答を並べる', () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="times" />);
  fireEvent.click(screen.getByTestId(`time-${slots[0]}-true`));
  fireEvent.click(screen.getByTestId(`time-${slots[1]}-false`));
  fireEvent.click(screen.getByLabelText(/利用規約/));
  fireEvent.click(screen.getByTestId('date-first-answer-review'));
  const modal = within(screen.getByRole('dialog', { name: '回答を保存する' }));
  expect(modal.getAllByText('2026/11/7(土)')).toHaveLength(1);
  expect(modal.getAllByRole('listitem')).toHaveLength(2);
  expect(modal.getByRole('img', { name: '○' })).toBeInTheDocument();
  expect(modal.getByRole('img', { name: '×' })).toBeInTheDocument();
});

it('コメントを開くと入力欄へフォーカスし、入力中の更新でもフォーカスを維持する', () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="days" />);
  fireEvent.click(screen.getByRole('button', { name: /のコメント（入力済み）/ }));
  const input = screen.getByRole('textbox', { name: /のコメント/ });
  expect(input).toHaveFocus();
  fireEvent.change(input, { target: { value: '入力を続ける' } });
  expect(input).toHaveFocus();
});

it('記号の操作中もコメントUIを無効表示へ切り替えず、誤操作だけを防ぐ', () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="days" />);
  const comment = screen.getByRole('button', { name: /のコメント（入力済み）/ });
  fireEvent.click(comment);
  const input = screen.getByRole('textbox', { name: /のコメント/ });
  fireEvent.pointerDown(screen.getByTestId(`day-${ids[0]}-yes`), { pointerId: 1, button: 0 });
  expect(comment).not.toBeDisabled();
  expect(input).not.toBeDisabled();
  expect(input).toHaveAttribute('readonly');
  fireEvent.click(comment);
  expect(input).toBeInTheDocument();
  fireEvent.pointerCancel(window, { pointerId: 1 });
  expect(input).not.toHaveAttribute('readonly');
});

it('過去に△だった日でも、ドラッグ中に時間欄を再展開せず終了後に開く', () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={null} kind="days" />);
  const first = screen.getByTestId(`day-${ids[0]}-maybe`);
  fireEvent.click(first, { detail: 0 });
  expect(document.querySelectorAll('[data-time-grid]')).toHaveLength(1);
  fireEvent.click(screen.getByTestId(`day-${ids[0]}-no`), { detail: 0 });
  expect(document.querySelectorAll('[data-time-grid]')).toHaveLength(0);
  fireEvent.pointerDown(first, { pointerId: 1, button: 0 });
  expect(document.querySelectorAll('[data-time-grid]')).toHaveLength(0);
  fireEvent.pointerCancel(window, { pointerId: 1 });
  expect(screen.getByTestId(`day-${ids[0]}-no`)).toHaveAttribute('aria-pressed', 'true');
  fireEvent.pointerDown(first, { pointerId: 2, button: 0 });
  expect(document.querySelectorAll('[data-time-grid]')).toHaveLength(0);
  fireEvent.pointerUp(window, { pointerId: 2 });
  expect(document.querySelectorAll('[data-time-grid]')).toHaveLength(1);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('回答のない日は取得済みの参加者をすぐに表示し、後から届いた回答で更新する', async () => {
  let finish!: (value: Awaited<ReturnType<typeof getDateFirstDayDetails>>) => void;
  jest.mocked(getDateFirstDayDetails).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const emptyData = {
    ...data,
    days: data.days.map((day) => ({ ...day, yes: 0, maybe: 0, no: 0, unanswered: 1 })),
  };
  render(<DateFirstEventView data={emptyData} />);
  fireEvent.click(screen.getByTestId(`day-results-${ids[0]}`));
  const panel = within(screen.getByRole('dialog', { name: /回答詳細/ }));
  expect(panel.getByText('参加者')).toBeInTheDocument();
  expect(within(panel.getByRole('list')).getByText('未回答', { exact: true })).toBeInTheDocument();
  expect(getDateFirstDayDetails).toHaveBeenCalledTimes(1);
  await act(async () =>
    finish([{ id: participant, name: '参加者', status: 'yes', comment: null, intervals: [] }]),
  );
  expect(panel.getByText('○', { exact: true })).toBeInTheDocument();
});

it('参加者がいない日も通信せず、空の状態をすぐに表示する', () => {
  const emptyData = {
    ...data,
    participants: [],
    days: data.days.map((day) => ({ ...day, yes: 0, maybe: 0, no: 0, unanswered: 0 })),
  };
  render(<DateFirstEventView data={emptyData} />);
  fireEvent.click(screen.getByTestId(`day-results-${ids[0]}`));
  expect(screen.getByText('まだ回答はありません。')).toBeInTheDocument();
  expect(getDateFirstDayDetails).not.toHaveBeenCalled();
});

it('詳細取得に失敗しても参加者名を表示し、再試行できる', async () => {
  jest
    .mocked(getDateFirstDayDetails)
    .mockRejectedValueOnce(new Error('failed'))
    .mockResolvedValueOnce([
      { id: participant, name: '参加者', status: 'yes', comment: null, intervals: [] },
    ]);
  render(<DateFirstEventView data={data} />);
  fireEvent.click(screen.getByTestId(`day-results-${ids[0]}`));
  const panel = within(screen.getByRole('dialog', { name: /回答詳細/ }));
  expect(await panel.findByRole('alert')).toHaveTextContent('回答の詳細を取得できませんでした。');
  expect(panel.getByText('参加者')).toBeInTheDocument();
  fireEvent.click(panel.getByRole('button', { name: '再試行' }));
  await waitFor(() => expect(getDateFirstDayDetails).toHaveBeenCalledTimes(2));
  expect(await panel.findByText('○', { exact: true })).toBeInTheDocument();
});

it('回答を取得中も参加者を表示し、受信後に回答とコメントを表示する', async () => {
  let finish!: (value: Awaited<ReturnType<typeof getDateFirstDayDetails>>) => void;
  jest.mocked(getDateFirstDayDetails).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  render(<DateFirstEventView data={data} />);
  fireEvent.click(screen.getByTestId(`day-results-${ids[0]}`));
  const panel = within(screen.getByRole('dialog', { name: /回答詳細/ }));
  expect(panel.getByText('参加者')).toBeInTheDocument();
  expect(panel.getByRole('status')).toHaveTextContent('回答を読み込み中');
  expect(panel.getByRole('status').parentElement?.querySelector('.skeleton')).toBeInTheDocument();
  expect(getDateFirstDayDetails).toHaveBeenCalledTimes(1);
  await act(async () =>
    finish([
      {
        id: participant,
        name: '参加者',
        status: 'maybe',
        comment: '詳細コメント',
        intervals: [[600, 660]],
      },
    ]),
  );
  expect(await panel.findByText('10:00〜11:00')).toBeInTheDocument();
  fireEvent.click(panel.getByRole('button', { name: '参加者さんのコメント' }));
  expect(panel.getByText('詳細コメント')).toBeInTheDocument();
});

it('詳細パネルで回答とコメントを確認し、別のマスへ切り替えると表示を更新する', async () => {
  jest.mocked(getDateFirstDayDetails).mockResolvedValue([
    {
      id: participant,
      name: '参加者',
      status: 'maybe',
      comment: '詳細コメント',
      intervals: [
        [600, 660],
        [1440, 1800],
      ],
    },
  ]);
  render(<DateFirstEventView data={data} />);
  expect(getDateFirstDayDetails).not.toHaveBeenCalled();
  fireEvent.click(screen.getByTestId(`day-results-${ids[0]}`));
  fireEvent.click(await screen.findByRole('button', { name: '参加者さんのコメント' }));
  expect(screen.getByText('詳細コメント')).toBeInTheDocument();
  expect(screen.getByText('10:00〜11:00、24:00〜翌6:00')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '回答詳細を閉じる' }));
  expect(screen.queryByText('詳細コメント')).not.toBeInTheDocument();
  fireEvent.click(screen.getByTestId(`day-results-${ids[1]}`));
  await screen.findByRole('button', { name: '参加者さんのコメント' });
  expect(screen.queryByText('詳細コメント')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '参加者さんのコメント' }));
  expect(screen.getByText('詳細コメント')).toBeInTheDocument();
});

it('ホバー詳細は画面端でアンカーの反対側へ置き、隣の候補へ移動できる', () => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
  render(<DateFirstEventView data={data} />);
  const first = screen.getByTestId(`day-results-${ids[0]}`);
  const second = screen.getByTestId(`day-results-${ids[1]}`);
  jest.spyOn(first, 'getBoundingClientRect').mockReturnValue({
    x: 1200,
    y: 160,
    left: 1200,
    right: 1232,
    top: 160,
    bottom: 192,
    width: 32,
    height: 32,
    toJSON: () => ({}),
  });

  fireEvent.pointerEnter(first, { pointerType: 'mouse' });
  const hoverPanel = screen.getByRole('dialog', { name: /2026\/11\/7.*回答詳細/ });
  expect(hoverPanel).toHaveStyle({ left: '808px', pointerEvents: 'none' });

  fireEvent.pointerEnter(second, { pointerType: 'mouse' });
  expect(screen.getByRole('dialog', { name: /2026\/11\/8.*回答詳細/ })).toBeInTheDocument();
  fireEvent.click(second);
  expect(screen.getByRole('dialog', { name: /2026\/11\/8.*回答詳細/ })).toHaveStyle({
    pointerEvents: 'auto',
  });
});

it('同じ記号の単独再タップは未回答にし、別日付を送信しない', async () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="days" />);
  fireEvent.click(screen.getByTestId(`day-${ids[0]}-maybe`), { detail: 0 });
  await reviewAndSave();
  expect(saveDateFirst).toHaveBeenCalledWith(
    expect.objectContaining({ changes: [{ id: ids[0], status: null }] }),
  );
  expect(screen.getByText('入力を保持しています')).toBeInTheDocument();
});
it('複数日への△ドラッグで自動的に一括入力を開き、設定後は個別に修正できる', () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="days" />);
  const first = screen.getByTestId(`day-${ids[0]}-maybe`);
  const second = screen.getByTestId(`day-${ids[1]}-maybe`);
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => second });
  fireEvent.pointerDown(first, { pointerId: 1, button: 0, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: 10, clientY: 80, buttons: 1 });
  expect(second).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByTestId(`day-answer-${ids[1]}`).querySelector('[data-time-grid]')).toBeNull();
  fireEvent.pointerUp(window, { pointerId: 1 });
  Reflect.deleteProperty(document, 'elementFromPoint');
  const modal = screen.getByRole('dialog', { name: '△の日の参加可能時間' });
  expect(within(modal).getAllByRole('checkbox', { checked: true })).toHaveLength(3);
  expect(within(modal).getByRole('button', { name: '選択した日へ設定' })).toBeDisabled();
  fireEvent.click(within(modal).getByRole('button', { name: '11:00〜12:00' }), { detail: 0 });
  fireEvent.click(within(modal).getByRole('button', { name: '選択した日へ設定' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  const firstTime = within(screen.getByTestId(`day-answer-${ids[0]}`)).getByRole('button', {
    name: '11:00〜12:00',
  });
  fireEvent.click(firstTime, { detail: 0 });
  expect(firstTime).toHaveAttribute('aria-pressed', 'false');
  expect(
    within(screen.getByTestId(`day-answer-${ids[1]}`)).getByRole('button', {
      name: '11:00〜12:00',
    }),
  ).toHaveAttribute('aria-pressed', 'true');
});

it('△から×を経て△へ戻すと個別の時間とコメントが復元する', () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="days" />);
  fireEvent.click(screen.getByTestId(`day-${ids[0]}-no`), { detail: 0 });
  fireEvent.click(screen.getByTestId(`day-${ids[0]}-maybe`), { detail: 0 });
  expect(
    within(screen.getByTestId(`day-answer-${ids[0]}`)).getByRole('button', {
      name: '10:00〜11:00',
    }),
  ).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /のコメント（入力済み）/ }));
  expect(screen.getByRole('textbox', { name: /のコメント/ })).toHaveValue('元のコメント');
});

it('自動表示した一括入力をキャンセルすると、各日付の時間を維持する', () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="days" />);
  const second = screen.getByTestId(`day-${ids[1]}-maybe`);
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => second });
  fireEvent.pointerDown(screen.getByTestId(`day-${ids[0]}-maybe`), { pointerId: 1, button: 0 });
  fireEvent.pointerMove(window, { pointerId: 1, buttons: 1, clientY: 80 });
  fireEvent.pointerUp(window, { pointerId: 1 });
  Reflect.deleteProperty(document, 'elementFromPoint');
  const modal = screen.getByRole('dialog', { name: '△の日の参加可能時間' });
  fireEvent.click(within(modal).getByRole('button', { name: '11:00〜12:00' }), { detail: 0 });
  fireEvent.click(within(modal).getByRole('button', { name: 'キャンセル' }));
  const first = within(screen.getByTestId(`day-answer-${ids[0]}`));
  expect(first.getByRole('button', { name: '10:00〜11:00' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(first.getByRole('button', { name: '11:00〜12:00' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  expect(saveDateFirst).not.toHaveBeenCalled();
});

it('コメント単独編集では記号・時間・sourceを送信しない', async () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="days" />);
  fireEvent.click(screen.getByRole('button', { name: /のコメント（入力済み）/ }));
  fireEvent.change(screen.getByRole('textbox', { name: /のコメント/ }), {
    target: { value: 'コメント更新' },
  });
  await reviewAndSave();
  expect(saveDateFirst).toHaveBeenCalledWith(
    expect.objectContaining({ changes: [{ id: ids[0], comment: 'コメント更新' }] }),
  );
});
it.each([true, false])('候補期間の予定は確認後にだけ入力する（取り込む: %s）', (apply) => {
  render(
    <DateFirstAnswerEditor
      data={data}
      initialAnswer={answer}
      kind="days"
      scheduleDraft={{
        days: [{ id: ids[1], status: 'maybe', intervals: [[660, 720]] }],
        times: [],
      }}
    />,
  );
  const dialog = screen.getByRole('dialog', { name: '予定を取り込みますか？' });
  const day = screen.getByTestId(`day-${ids[1]}-maybe`);
  expect(day).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(
    within(dialog).getByRole('button', { name: apply ? '取り込む' : '取り込まずに続ける' }),
  );
  expect(dialog).not.toBeInTheDocument();
  expect(day).toHaveAttribute('aria-pressed', String(apply));
  expect(saveDateFirst).not.toHaveBeenCalled();
});
it('同じ自動回答や未登録の予定では確認を表示せず、コメントだけの編集を維持する', async () => {
  render(
    <DateFirstAnswerEditor
      data={data}
      initialAnswer={answer}
      kind="days"
      scheduleDraft={{
        days: [
          { id: ids[0], status: 'maybe', intervals: [[600, 660]] },
          { id: ids[1], status: null, intervals: [] },
        ],
        times: [],
      }}
    />,
  );
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /のコメント（入力済み）/ }));
  fireEvent.change(screen.getByRole('textbox', { name: /のコメント/ }), {
    target: { value: 'コメントだけ更新' },
  });
  await reviewAndSave();
  expect(saveDateFirst).toHaveBeenCalledWith(
    expect.objectContaining({ changes: [{ id: ids[0], comment: 'コメントだけ更新' }] }),
  );
});
it('保存後は同じ参加者IDを保って完了画面へ進む', async () => {
  jest.mocked(saveDateFirst).mockResolvedValue({ success: true, value: { id: participant } });
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="days" />);
  fireEvent.click(screen.getByTestId(`day-${ids[0]}-yes`), { detail: 0 });
  await reviewAndSave();
  await waitFor(() =>
    expect(mockPush).toHaveBeenCalledWith(
      `/event/${data.event.token}/input/complete?participant_id=${participant}&kind=days`,
    ),
  );
});
it('時間回答の入口では本人の既存回答を継続し、初回回答を区別する', () => {
  render(<DateFirstEventView data={data} myParticipantId={participant} />);
  expect(screen.getByRole('link', { name: '時間を回答する' })).toHaveAttribute(
    'href',
    `/event/${data.event.token}/input?participant_id=${participant}&kind=times`,
  );
  expect(screen.getByRole('link', { name: '初めて回答する' })).toHaveAttribute(
    'href',
    `/event/${data.event.token}/input?kind=times`,
  );
});
it('参加者を非表示にすると、ヒートマップの人数も選択対象に揃う', async () => {
  jest
    .mocked(getDateFirstComparison)
    .mockResolvedValue([
      { id: participant, days: [{ id: ids[0], status: 'yes', hasComment: false }], times: [] },
    ]);
  render(<DateFirstEventView data={data} />);
  const summary = screen.getByText('参加者の表示・共通日程の共有');
  const panel = summary.closest('details')!;
  fireEvent.click(summary);
  const participantButton = await within(panel).findByRole('button', {
    name: '参加者',
    pressed: false,
  });
  fireEvent.click(participantButton);
  expect(screen.getByTestId(`day-results-${ids[0]}`)).toHaveAccessibleName(/回答なし、未回答0人/);
  expect(screen.getByText('表示0人 / 参加者1人')).toBeInTheDocument();
});
it('△からは全枠が被覆される候補だけを提案し、明示採用・保存するまで正式回答にしない', async () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="times" />);
  fireEvent.click(screen.getByRole('button', { name: '△の時間から提案を確認' }));
  const modal = screen.getByRole('dialog', { name: '△の時間からの提案' });
  expect(within(modal).getAllByRole('listitem')).toHaveLength(1);
  expect(saveDateFirst).not.toHaveBeenCalled();
  fireEvent.click(within(modal).getByRole('button', { name: '提案を入力に採用' }));
  await reviewAndSave();
  expect(saveDateFirst).toHaveBeenCalledWith(
    expect.objectContaining({ changes: [{ id: slots[0], availability: true }] }),
  );
});
it('手動の未回答は、△からの提案でも上書きしない', () => {
  render(
    <DateFirstAnswerEditor
      data={data}
      initialAnswer={{ ...answer, times: [{ id: slots[0], availability: null, source: 'manual' }] }}
      kind="times"
    />,
  );
  expect(screen.queryByRole('button', { name: '△の時間から提案を確認' })).not.toBeInTheDocument();
});
it('競合時は入力を保持し、最新確認後も未編集コメントを上書きしない', async () => {
  jest
    .mocked(saveDateFirst)
    .mockResolvedValue({ success: false, code: 'stale_revision', message: '競合' });
  jest.mocked(getDateFirstAnswer).mockResolvedValue({
    ...answer,
    dayRevision: '1',
    days: [{ ...answer.days[0], comment: '別の人の更新' }],
  });
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="days" />);
  fireEvent.click(screen.getByTestId(`day-${ids[0]}-yes`), { detail: 0 });
  await reviewAndSave();
  const modal = await screen.findByRole('dialog', { name: '他の変更が保存されています' });
  expect(within(modal).getByText(/別の人の更新/)).toBeInTheDocument();
  fireEvent.click(within(modal).getByRole('button', { name: '最新内容を踏まえて編集を続ける' }));
  expect(screen.getByTestId(`day-${ids[0]}-yes`)).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByTestId('date-first-answer-review'));
  continuePastUnanswered();
  fireEvent.click(
    within(screen.getByRole('dialog', { name: '回答を保存する' })).getByRole('button', {
      name: 'この内容で保存',
    }),
  );
  await waitFor(() => expect(saveDateFirst).toHaveBeenCalledTimes(2));
  expect(saveDateFirst).toHaveBeenLastCalledWith(
    expect.objectContaining({ revision: '1', changes: [{ id: ids[0], status: 'yes' }] }),
  );
});

it('日付共有は連日の○を分け、△と連続時間を含めない', async () => {
  jest.mocked(getDateFirstComparison).mockResolvedValue([
    {
      id: participant,
      days: ids.map((id, i) => ({ id, status: i === 2 ? 'maybe' : 'yes', hasComment: false })),
      times: [],
    },
  ]);
  render(
    <DateFirstEventView
      data={{ ...data, event: { ...data.event, stage: 'days', baseRanges: [[1080, 1320]] } }}
    />,
  );
  fireEvent.click(screen.getByText('参加者の表示・共通日程の共有'));
  const open = await screen.findByTestId('share-preview-open');
  await waitFor(() => expect(open).toBeEnabled());
  fireEvent.click(open);
  const preview = await screen.findByTestId('share-preview');
  expect(preview).toHaveTextContent('予定時間帯：18:00〜22:00');
  expect(preview).toHaveTextContent('2026/11/7(土)');
  expect(preview).toHaveTextContent('2026/11/8(日)');
  expect(preview).not.toHaveTextContent('2026/11/9');
  expect(within(preview).queryByTestId('share-duration')).toBeNull();
});
it('時間だけを編集中に△が×へ変わってもIDだけの変更を再送しない', async () => {
  jest
    .mocked(saveDateFirst)
    .mockResolvedValue({ success: false, code: 'stale_revision', message: '競合' });
  jest.mocked(getDateFirstAnswer).mockResolvedValue({
    ...answer,
    dayRevision: '1',
    days: [{ ...answer.days[0], status: 'no', intervals: [] }],
  });
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="days" />);
  fireEvent.click(screen.getByRole('button', { name: '11:00〜12:00' }), { detail: 0 });
  await reviewAndSave();
  fireEvent.click(await screen.findByRole('button', { name: '最新内容を踏まえて編集を続ける' }));
  fireEvent.click(screen.getByTestId(`day-${ids[1]}-yes`), { detail: 0 });
  fireEvent.click(screen.getByTestId('date-first-answer-review'));
  continuePastUnanswered();
  fireEvent.click(screen.getByRole('button', { name: 'この内容で保存' }));
  await waitFor(() =>
    expect(saveDateFirst).toHaveBeenLastCalledWith(
      expect.objectContaining({ revision: '1', changes: [{ id: ids[1], status: 'yes' }] }),
    ),
  );
});

it('参加者を切り替えても再取得せず、詳細時間の○と×、未回答を再集計する', async () => {
  const second = '88888888-8888-4888-8888-888888888888';
  jest.mocked(getDateFirstComparison).mockResolvedValue([
    { id: participant, days: [], times: [{ id: slots[0], availability: true }] },
    { id: second, days: [], times: [{ id: slots[0], availability: false }] },
  ]);
  render(
    <DateFirstEventView
      data={{ ...data, participants: [...data.participants, { id: second, name: '二人目' }] }}
    />,
  );
  expect(getDateFirstComparison).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('参加者の表示・共通日程の共有'));
  const toggle = await screen.findByRole('button', { name: '二人目', pressed: false });
  fireEvent.click(screen.getByRole('button', { name: '2026/11/7(土)' }));
  expect(screen.getByText('○1・×1・未回答0')).toBeInTheDocument();
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('○1・×0・未回答0')).toBeInTheDocument();
  expect(screen.getByText('○0・×0・未回答1')).toBeInTheDocument();
  expect(getDateFirstComparison).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByTestId('share-preview-open'));
  expect(await screen.findByTestId('share-duration')).toBeInTheDocument();
  expect(screen.getByTestId('share-preview-text')).toHaveTextContent('10:00-11:00');
});

it('保存済みの×を未回答に戻し、○に変更しても同じ時間枠だけが更新される', async () => {
  render(
    <DateFirstAnswerEditor
      data={data}
      kind="times"
      initialAnswer={{
        ...answer,
        times: [{ id: slots[0], availability: false, source: 'manual' }],
      }}
    />,
  );
  const no = screen.getByRole('button', { name: '10:00〜11:00 × 参加不可', pressed: true });
  const yes = screen.getByRole('button', { name: '10:00〜11:00 ○ 参加可能', pressed: false });
  fireEvent.click(no);
  expect(no).toHaveAttribute('aria-pressed', 'false');
  expect(yes).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(yes);
  expect(yes).toHaveAttribute('aria-pressed', 'true');
  expect(no).toHaveAttribute('aria-pressed', 'false');
  await reviewAndSave();
  expect(saveDateFirst).toHaveBeenCalledWith(
    expect.objectContaining({ changes: [{ id: slots[0], availability: true }] }),
  );
});

it('日付の解除を取り消すと時間も戻り、時間だけ外せば日付を残せる', () => {
  render(
    <DateFirstFinalization
      data={{
        ...data,
        days: data.days.map((d, i) => ({ ...d, confirmed: i === 0 })),
        slots: data.slots.map((s, i) => ({ ...s, finalized: i === 0 })),
      }}
    />,
  );
  const day = screen.getByTestId(`finalize-day-${ids[0]}`);
  const review = screen.getByTestId('date-first-finalize-review');
  expect(review).toBeDisabled();
  fireEvent.click(day);
  expect(screen.getByText('解除予定')).toBeVisible();
  expect(review).toBeEnabled();
  fireEvent.click(day);
  const time = screen.getByTestId(`finalize-time-${slots[0]}`);
  expect(time).toBeChecked();
  expect(review).toBeDisabled();
  fireEvent.click(time);
  expect(day).toBeChecked();
  expect(screen.getByText('変更後：時間未定')).toBeVisible();
  expect(review).toBeEnabled();
});

it('日付をドラッグしている間だけ時間範囲の拡張を無効にする', () => {
  render(<DateFirstAnswerEditor data={data} initialAnswer={answer} kind="days" />);
  const buttons = screen.getAllByRole('button', { name: /表示を1時間/ });
  expect(buttons).toHaveLength(2);
  buttons.forEach((button) => expect(button).toBeEnabled());
  fireEvent.pointerDown(screen.getByTestId(`day-${ids[1]}-yes`), { pointerId: 1, button: 0 });
  buttons.forEach((button) => expect(button).toBeDisabled());
  fireEvent.pointerCancel(window, { pointerId: 1 });
  buttons.forEach((button) => expect(button).toBeEnabled());
});

it('候補日の表示を切り替えても別のページで選んだ時間を保存対象に含める', async () => {
  const days = Array.from({ length: 8 }, (_, i) => ({
    ...data.days[0],
    id: 'day' + i,
    date: '2027-01-0' + (i + 1),
  }));
  const candidates = Array.from({ length: 13 }, (_, i) => ({
    ...data.slots[0],
    id: 'time' + i,
    dayId: days[i % 8].id,
    start: 600 + i * 30,
    end: 630 + i * 30,
  }));
  render(<DateFirstFinalization data={{ ...data, days, slots: candidates }} />);
  fireEvent.click(screen.getByTestId('finalize-day-day0'));
  fireEvent.click(screen.getByRole('button', { name: /時間を選択・変更/ }));
  fireEvent.click(screen.getByTestId('finalize-time-time0'));
  fireEvent.click(screen.getByRole('button', { name: '次の候補日' }));
  fireEvent.click(screen.getByTestId('finalize-day-day7'));
  fireEvent.click(screen.getByRole('button', { name: '前の候補日' }));
  expect(screen.getByTestId('finalize-time-time0')).toBeChecked();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
  expect(screen.getByTestId('finalize-day-day7')).toBeChecked();
  fireEvent.click(screen.getByTestId('date-first-finalize-review'));
  const dialog = screen.getByRole('dialog');
  expect(dialog).toHaveTextContent('10:00〜10:30');
  expect(dialog).toHaveTextContent('時間未定');
  fireEvent.click(within(dialog).getByRole('button', { name: 'この内容で確定' }));
  await waitFor(() =>
    expect(saveDateFirst).toHaveBeenCalledWith(
      expect.objectContaining({ dayIds: ['day0', 'day7'], timeIds: ['time0'] }),
    ),
  );
});

it('解除内容を明示し、変更のない日付は件数だけを確認する', () => {
  render(
    <DateFirstFinalization
      data={{
        ...data,
        days: data.days.map((day) => ({ ...day, confirmed: true })),
        slots: data.slots.map((slot) => ({ ...slot, finalized: true })),
      }}
    />,
  );
  fireEvent.click(screen.getByTestId(`finalize-day-${ids[0]}`));
  fireEvent.click(screen.getByTestId('date-first-finalize-review'));
  const dialog = screen.getByRole('dialog');
  expect(dialog).toHaveTextContent('変更なし 2日');
  expect(dialog).toHaveTextContent('日時の確定を解除');
  expect(dialog).toHaveTextContent('10:00〜11:00');
  expect(dialog).not.toHaveTextContent('2026/11/8');
});
