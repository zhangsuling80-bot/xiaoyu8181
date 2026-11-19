import { useCallback, useEffect, useState } from 'react';
import { checkJob, ApiError } from '../services/api';
import type { ComplianceIssue, ComplianceResult, IssueLevel } from '../types';

const LEVEL_LABEL: Record<IssueLevel, string> = { high: '高风险', medium: '需核实', low: '建议补充' };
const LEVEL_CLASS: Record<IssueLevel, string> = { high: 'lv-high', medium: 'lv-mid', low: 'lv-low' };

interface Props {
  jobId: string;
  unlocked: boolean;
  /** 文案保存后递增，用于触发重新检查 */
  version: number;
}

interface RuleGroup {
  label: string;
  advice: string;
  items: ComplianceIssue[];
}

/** 把同一规则的多次命中折叠成一组，避免同一风险词刷屏。 */
function groupByRule(items: ComplianceIssue[]): RuleGroup[] {
  const map = new Map<string, RuleGroup>();
  for (const item of items) {
    const group = map.get(item.id);
    if (group) group.items.push(item);
    else map.set(item.id, { label: item.label, advice: item.advice, items: [item] });
  }
  return [...map.values()];
}

export function CompliancePanel({ jobId, unlocked, version }: Props) {
  const [result, setResult] = useState<ComplianceResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      setResult(await checkJob(jobId));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : '检查失败，请稍后重试。');
    } finally {
      setBusy(false);
    }
  }, [jobId]);

  useEffect(() => {
    void run();
  }, [run, version]);

  const levels: IssueLevel[] = ['high', 'medium', 'low'];

  return (
    <section className="panel compliance" aria-busy={busy}>
      <div className="section-heading">
        <h2>上架体检</h2>
        <button className="text-button" type="button" disabled={busy} onClick={() => void run()}>
          {busy ? '检查中…' : '重新检查'}
        </button>
      </div>

      <p className="fine">
        依据常见平台规则与广告法高频风险词做规则匹配，只提示、不判定，也不代表平台审核结论。
        {!unlocked && ' 解锁后会检查完整文案。'}
      </p>

      {error && <div className="notice error" role="alert">{error}</div>}

      {!result && busy && (
        <div>
          <div className="skeleton sk-line" />
          <div className="skeleton sk-line short" />
        </div>
      )}

      {result && (
        <>
          <div className="check-summary">
            <span className={result.stats.high > 0 ? 'chip danger' : 'chip muted'}>高风险 {result.stats.high}</span>
            <span className={result.stats.medium > 0 ? 'chip warn' : 'chip muted'}>需核实 {result.stats.medium}</span>
            <span className="chip">建议 {result.stats.low}</span>
            <span className="chip muted">共检查 {result.fieldCount} 段</span>
          </div>

          {result.issues.length === 0 ? (
            <div className="check-clean">
              <strong>未发现明显风险</strong>
              <p className="fine">已检查 {result.fieldCount} 段文本。仍建议发布前自行核对商品事实与平台规则。</p>
            </div>
          ) : (
            <div className="issue-list">
              {levels.map((level) => {
                const items = result.issues.filter((issue) => issue.level === level);
                if (items.length === 0) return null;
                const groups = groupByRule(items);
                return (
                  <section key={level} className="issue-group">
                    <h3 className={`issue-heading ${LEVEL_CLASS[level]}`}>{LEVEL_LABEL[level]} · {items.length} 处</h3>
                    {groups.map((group) => (
                      <article key={group.label} className="issue-item">
                        <div className="issue-top">
                          <span className={`dot ${LEVEL_CLASS[level]}`} aria-hidden="true" />
                          <strong>{group.label}</strong>
                          <span className="chip muted">{group.items.length} 处</span>
                        </div>
                        <ul className="issue-samples">
                          {group.items.slice(0, 3).map((item, index) => (
                            <li key={index}>
                              <span className="fine">{item.field}</span>
                              {item.excerpt && <span className="issue-excerpt">「{item.excerpt}」</span>}
                            </li>
                          ))}
                        </ul>
                        {group.items.length > 3 && (
                          <p className="fine">另有 {group.items.length - 3} 处同类命中未展开。</p>
                        )}
                        <p className="issue-advice">{group.advice}</p>
                      </article>
                    ))}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
