import {
  FEATURE_CONTENT_LIMITS,
  FEATURE_GROUPS,
  MCP_CAPABILITIES,
  MCP_ENDPOINT_URL,
  MCP_LIMITATIONS,
  MCP_NAV_DESCRIPTION,
  MCP_PROMPT_EXAMPLES,
  MCP_SETUP_STEPS,
} from '@/lib/features';
import {
  PRODUCT_UPDATES,
  UPDATE_CONTENT_LIMITS,
  formatUpdateDate,
  getLatestUpdate,
  getUpdateCategoryLabel,
} from '@/lib/updates';

describe('updates・features データ定義と更新ガード', () => {
  test('アップデート履歴は一意なID・目次ラベルを持ち、日付の新しい順に並んでいる', () => {
    expect(PRODUCT_UPDATES.length).toBeGreaterThan(0);

    const ids = PRODUCT_UPDATES.map((item) => item.id);
    const navLabels = PRODUCT_UPDATES.map((item) => item.navLabel);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(navLabels).size).toBe(navLabels.length);

    for (let i = 0; i < PRODUCT_UPDATES.length; i += 1) {
      expect(PRODUCT_UPDATES[i].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      if (i > 0) {
        expect(PRODUCT_UPDATES[i - 1].date >= PRODUCT_UPDATES[i].date).toBe(true);
      }
    }
  });

  test('アップデート文面が冗長化防止の文字数・件数上限を満たしている', () => {
    PRODUCT_UPDATES.forEach((item) => {
      expect(item.navLabel.length).toBeLessThanOrEqual(UPDATE_CONTENT_LIMITS.navLabelMaxLength);
      expect(item.navDescription.length).toBeLessThanOrEqual(
        UPDATE_CONTENT_LIMITS.navDescriptionMaxLength,
      );
      expect(item.title.length).toBeLessThanOrEqual(UPDATE_CONTENT_LIMITS.titleMaxLength);
      expect(item.summary.length).toBeLessThanOrEqual(UPDATE_CONTENT_LIMITS.summaryMaxLength);
      expect(item.summary).not.toBe(item.navDescription);

      if (item.highlights) {
        expect(item.highlights.length).toBeLessThanOrEqual(UPDATE_CONTENT_LIMITS.maxHighlights);
        item.highlights.forEach((line) => {
          expect(line.length).toBeLessThanOrEqual(UPDATE_CONTENT_LIMITS.highlightMaxLength);
        });
      }

      if (item.action) {
        expect(item.action.href.startsWith('/')).toBe(true);
      }
      if (item.secondaryAction) {
        expect(item.secondaryAction.href.startsWith('/')).toBe(true);
      }
    });
  });

  test('機能一覧・MCPガイド文面が冗長化防止の文字数上限を満たしている', () => {
    expect(FEATURE_GROUPS.length).toBeGreaterThan(0);

    FEATURE_GROUPS.forEach((group) => {
      expect(group.navLabel.length).toBeLessThanOrEqual(FEATURE_CONTENT_LIMITS.navLabelMaxLength);
      expect(group.navDescription.length).toBeLessThanOrEqual(
        FEATURE_CONTENT_LIMITS.navDescriptionMaxLength,
      );
      expect(group.items.length).toBeGreaterThan(0);
      group.items.forEach((entry) => {
        expect(entry.description.length).toBeLessThanOrEqual(
          FEATURE_CONTENT_LIMITS.entryDescriptionMaxLength,
        );
      });
      if (group.action) {
        expect(group.action.href.startsWith('/')).toBe(true);
      }
    });

    expect(MCP_ENDPOINT_URL).toMatch(/^https?:\/\/[^/]+\/mcp$/);
    expect(new URL(MCP_ENDPOINT_URL).pathname).toBe('/mcp');
    expect(MCP_NAV_DESCRIPTION.length).toBeLessThanOrEqual(
      FEATURE_CONTENT_LIMITS.navDescriptionMaxLength,
    );
    expect(MCP_CAPABILITIES.length).toBeGreaterThan(0);
    MCP_CAPABILITIES.forEach((line) => {
      expect(line.length).toBeLessThanOrEqual(FEATURE_CONTENT_LIMITS.mcpItemMaxLength);
    });
    expect(MCP_LIMITATIONS.length).toBeGreaterThan(0);
    MCP_LIMITATIONS.forEach((line) => {
      expect(line.length).toBeLessThanOrEqual(FEATURE_CONTENT_LIMITS.mcpItemMaxLength);
    });
    expect(MCP_SETUP_STEPS.length).toBe(3);
    MCP_SETUP_STEPS.forEach((step) => {
      expect(step.description.length).toBeLessThanOrEqual(
        FEATURE_CONTENT_LIMITS.mcpStepDescriptionMaxLength,
      );
    });

    const promptIds = MCP_PROMPT_EXAMPLES.map((item) => item.id);
    expect(promptIds.length).toBeGreaterThan(0);
    expect(new Set(promptIds).size).toBe(promptIds.length);
    MCP_PROMPT_EXAMPLES.forEach((example) => {
      expect(example.title.length).toBeLessThanOrEqual(
        FEATURE_CONTENT_LIMITS.mcpPromptTitleMaxLength,
      );
    });
  });

  test('getLatestUpdate は先頭のアップデートを返す', () => {
    expect(getLatestUpdate()).toEqual(PRODUCT_UPDATES[0]);
  });

  test('formatUpdateDate は YYYY-MM-DD を日本語表記へ整形する', () => {
    expect(formatUpdateDate('2026-12-22')).toBe('2026年12月22日');
    expect(formatUpdateDate('2026-07-05')).toBe('2026年7月5日');
    expect(formatUpdateDate('invalid')).toBe('invalid');
  });

  test('getUpdateCategoryLabel は種別ラベルを返す', () => {
    expect(getUpdateCategoryLabel('feature')).toBe('新機能');
    expect(getUpdateCategoryLabel('improvement')).toBe('改善');
  });
});
