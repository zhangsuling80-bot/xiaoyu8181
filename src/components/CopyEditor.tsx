import { useState } from 'react';
import type { CopyPack } from '../types';

interface Props {
  initial: CopyPack;
  onCancel: () => void;
  onSaved: (copy: CopyPack) => void;
  onSave: (copy: CopyPack) => Promise<void>;
}

/** 结构化编辑已购文案。不做增删条目，只改内容，避免破坏交付结构。 */
export function CopyEditor({ initial, onCancel, onSaved, onSave }: Props) {
  const [draft, setDraft] = useState<CopyPack>(() => JSON.parse(JSON.stringify(initial)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const setTitle = (index: number, value: string) =>
    setDraft((old) => ({ ...old, titles: old.titles.map((item, i) => (i === index ? value : item)) }));
  const setPoint = (index: number, value: string) =>
    setDraft((old) => ({ ...old, sellingPoints: old.sellingPoints.map((item, i) => (i === index ? value : item)) }));

  async function save() {
    setBusy(true);
    setError('');
    try {
      await onSave(draft);
      onSaved(draft);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '保存失败，请稍后重试。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="editor">
      <div className="editor-bar">
        <span className="badge warn">编辑中</span>
        <span className="fine">只改文字，不增删条目。保存后可再次编辑。</span>
        <div className="editor-actions">
          <button className="button small" type="button" disabled={busy} onClick={save}>{busy ? '保存中…' : '保存修改'}</button>
          <button className="button secondary small" type="button" disabled={busy} onClick={onCancel}>取消</button>
        </div>
      </div>

      {error && <div className="notice error" role="alert">{error}</div>}

      <fieldset disabled={busy}>
        <h3 className="editor-title">标题</h3>
        {draft.titles.map((title, index) => (
          <label key={index} className="editor-row">
            <span>标题 {index + 1}</span>
            <input value={title} maxLength={120} onChange={(event) => setTitle(index, event.target.value)} />
          </label>
        ))}

        <h3 className="editor-title">核心卖点</h3>
        {draft.sellingPoints.map((point, index) => (
          <label key={index} className="editor-row">
            <span>卖点 {index + 1}</span>
            <textarea rows={2} value={point} maxLength={200} onChange={(event) => setPoint(index, event.target.value)} />
          </label>
        ))}

        <h3 className="editor-title">详情页</h3>
        <label className="editor-row">
          <span>简介</span>
          <textarea
            rows={3}
            value={draft.detail.intro}
            onChange={(event) => setDraft((old) => ({ ...old, detail: { ...old.detail, intro: event.target.value } }))}
          />
        </label>
        {draft.detail.sections.map((section, index) => (
          <div key={index} className="editor-section">
            <input
              className="editor-heading"
              value={section.heading}
              maxLength={40}
              onChange={(event) => setDraft((old) => ({
                ...old,
                detail: {
                  ...old.detail,
                  sections: old.detail.sections.map((item, i) => (i === index ? { ...item, heading: event.target.value } : item)),
                },
              }))}
            />
            <textarea
              rows={4}
              value={section.body}
              onChange={(event) => setDraft((old) => ({
                ...old,
                detail: {
                  ...old.detail,
                  sections: old.detail.sections.map((item, i) => (i === index ? { ...item, body: event.target.value } : item)),
                },
              }))}
            />
          </div>
        ))}

        <h3 className="editor-title">社媒短文案</h3>
        {draft.social.map((item, index) => (
          <div key={index} className="editor-section">
            <input
              className="editor-heading"
              value={item.channel}
              maxLength={24}
              onChange={(event) => setDraft((old) => ({
                ...old,
                social: old.social.map((entry, i) => (i === index ? { ...entry, channel: event.target.value } : entry)),
              }))}
            />
            <textarea
              rows={3}
              value={item.text}
              onChange={(event) => setDraft((old) => ({
                ...old,
                social: old.social.map((entry, i) => (i === index ? { ...entry, text: event.target.value } : entry)),
              }))}
            />
          </div>
        ))}

        <h3 className="editor-title">买家问答</h3>
        {draft.faqs.map((faq, index) => (
          <div key={index} className="editor-section">
            <input
              className="editor-heading"
              value={faq.question}
              maxLength={120}
              onChange={(event) => setDraft((old) => ({
                ...old,
                faqs: old.faqs.map((entry, i) => (i === index ? { ...entry, question: event.target.value } : entry)),
              }))}
            />
            <textarea
              rows={3}
              value={faq.answer}
              onChange={(event) => setDraft((old) => ({
                ...old,
                faqs: old.faqs.map((entry, i) => (i === index ? { ...entry, answer: event.target.value } : entry)),
              }))}
            />
          </div>
        ))}
      </fieldset>
    </div>
  );
}
