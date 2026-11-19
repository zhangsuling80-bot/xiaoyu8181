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

  const groups: { level: IssueLevel; items: ComplianceIssue[] }[] = result
    ? (['high', 'medium', 'low'] as IssueLevel[]).map((level) => ({
      level,
      items: result.issues.filter((issue) => issue.level === level),
    })).filter((group) => group.items.length > 0)
    : [];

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
          </div>

          {result.issues.length === 0 ? (
            <div className="check-clean">
              <strong>未发现明显风险</strong>
              <p className="fine">已检查 {result.fieldCount} 段文本。仍建议发布前自行核对商品事实与平台规则。</p>
            </div>
          ) : (
            <ul className="issue-list">
              {groups.map((group) => (
                <li key={group.level} className="issue-group">
                  <h3 className={`issue-heading ${LEVEL_CLASS[group.level]}`}>{LEVEL_LABEL[group.level]} · {group.items.length}</h3>
                  <ul>
                    {group.items.map((issue, index) => (
                      <li key={`${issue.id}-${index}`} className="issue-item">
                        <div className="issue-top">
                          <span className={`dot ${LEVEL_CLASS[issue.level]}`} aria-hidden="true" />
                          <strong>{issue.label}</strong>
                          <span className="fine">{issue.field}</span>
                        </div>
                        {issue.excerpt && <p className="issue-excerpt">「{issue.excerpt}」</p>}
                        <p className="issue-advice">{issue.advice}</p>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
