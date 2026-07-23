import { useEffect, useState } from 'react';
import { trackPageView } from '../../../shared/analytics/analytics';
import { MarkdownFullscreenViewer, MarkdownRenderer, useToast } from '../../../shared/ui';
import type { AiEvaluationResult, AiEvaluationSeverity } from '../types';

function levelClass(level: string) {
  if (level.includes('优秀')) return 'is-excellent';
  if (level.includes('良好')) return 'is-good';
  if (level.includes('合格')) return 'is-pass';
  return 'is-weak';
}

function scoreClass(score: number) {
  if (score >= 90) return 'is-excellent';
  if (score >= 75) return 'is-good';
  if (score >= 60) return 'is-pass';
  return 'is-weak';
}

function severityLabel(severity: AiEvaluationSeverity) {
  return severity === 'high' ? '高风险' : severity === 'medium' ? '中风险' : '低风险';
}

function buildReportMarkdown(result: AiEvaluationResult, bidFileName?: string): string {
  const lines: string[] = [];
  lines.push('# AI 模拟评标报告');
  lines.push('');
  lines.push(`- 评标时间：${new Date(result.evaluatedAt).toLocaleString('zh-CN', { hour12: false })}`);
  if (bidFileName) lines.push(`- 投标文件：${bidFileName}`);
  lines.push(`- 综合得分：**${result.totalScore} 分**（${result.level}）`);
  lines.push('');
  lines.push('## 总体评价');
  lines.push(result.summary);
  lines.push('');
  lines.push('## 维度评分');
  for (const item of result.items) {
    lines.push(`### ${item.name}：${item.score} 分`);
    lines.push(item.reason);
    if (item.highlights.length) {
      lines.push('');
      lines.push('**亮点：**');
      item.highlights.forEach((highlight) => lines.push(`- ${highlight}`));
    }
    if (item.gaps.length) {
      lines.push('');
      lines.push('**不足：**');
      item.gaps.forEach((gap) => lines.push(`- ${gap}`));
    }
    lines.push('');
  }
  if (result.strengths.length) {
    lines.push('## 整体优势');
    result.strengths.forEach((strength) => lines.push(`- ${strength}`));
    lines.push('');
  }
  if (result.weaknesses.length) {
    lines.push('## 主要短板');
    result.weaknesses.forEach((weakness) => lines.push(`- ${weakness}`));
    lines.push('');
  }
  if (result.suggestions.length) {
    lines.push('## 改进建议');
    result.suggestions.forEach((suggestion) => lines.push(`- ${suggestion}`));
    lines.push('');
  }
  if (result.riskItems.length) {
    lines.push('## 风险项');
    result.riskItems.forEach((risk) => {
      lines.push(`- **${risk.title}**（${severityLabel(risk.severity)}）：${risk.reason}`);
      if (risk.suggestion) lines.push(`  - 应对：${risk.suggestion}`);
    });
  }
  return lines.join('\n');
}

function AiEvaluationPage() {
  const [bidFileName, setBidFileName] = useState('');
  const [bidText, setBidText] = useState('');
  const [tenderText, setTenderText] = useState('');
  const [criteria, setCriteria] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [result, setResult] = useState<AiEvaluationResult | null>(null);
  const [reportMarkdown, setReportMarkdown] = useState('');
  const { showToast } = useToast();

  useEffect(() => {
    trackPageView('ai-evaluation/home');
    const bridge = window.citichic;
    if (!bridge) return;
    void bridge.aiEvaluation.getDefaultCriteria()
      .then((list) => {
        if (Array.isArray(list) && list.length) setCriteria(list);
      })
      .catch(() => {
        // 接口未就绪时使用服务端默认维度，忽略错误
      });
  }, []);

  const canEvaluate = bidText.trim().length > 0 && !evaluating;

  async function handlePickBid() {
    try {
      setPicking(true);
      const bridge = window.citichic;
      if (!bridge) {
        showToast('客户端未就绪，请稍候重试', 'error');
        return;
      }
      const picked = await bridge.aiEvaluation.pickDocument();
      if (picked.success && picked.markdown) {
        setBidFileName(picked.fileName || '投标文件');
        setBidText(picked.markdown);
        setResult(null);
        setReportMarkdown('');
        showToast(`已读取 ${picked.fileName || '投标文件'}（${picked.characterCount || 0} 字）`, 'success');
      } else {
        showToast(picked.message || '未选择文件', picked.message === '已取消选择' ? 'info' : 'error');
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : '读取文件失败', 'error');
    } finally {
      setPicking(false);
    }
  }

  async function handleEvaluate() {
    if (!canEvaluate) return;
    try {
      setEvaluating(true);
      setResult(null);
      setReportMarkdown('');
      const bridge = window.citichic;
      if (!bridge) {
        showToast('客户端未就绪，请稍候重试', 'error');
        return;
      }
      const evaluated = await bridge.aiEvaluation.evaluate({
        bidMarkdown: bidText,
        tenderMarkdown: tenderText,
        criteria,
      });
      setResult(evaluated);
      setReportMarkdown(buildReportMarkdown(evaluated, bidFileName || undefined));
      showToast('评标完成', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : '评标失败，请检查模型配置后重试', 'error');
    } finally {
      setEvaluating(false);
    }
  }

  async function copyReport() {
    if (!reportMarkdown) return;
    try {
      await navigator.clipboard.writeText(reportMarkdown);
      showToast('评标报告已复制到剪贴板', 'success');
    } catch {
      showToast('复制失败，请手动选择文本复制', 'error');
    }
  }

  return (
    <div className="page-stack ai-evaluation-page">
      <section className="ai-evaluation-workspace-bar">
        <div className="ai-evaluation-breadcrumb">
          <span className="section-kicker">标书检查</span>
          <strong>AI 模拟评标</strong>
          <p>上传投标文件，AI 将模拟评标专家多维度打分并出具评标报告，帮助你在正式投标前发现薄弱环节、规避失分风险。</p>
        </div>
      </section>

      <div className="ai-evaluation-layout">
        <section className="ai-evaluation-input-panel">
          <div className="ai-evaluation-panel-head">
            <strong>投标文件</strong>
            <span>{bidFileName || '尚未上传'} · {bidText.length} 字</span>
          </div>
          <div className="ai-evaluation-input-actions">
            <button type="button" className="primary-action" onClick={() => void handlePickBid()} disabled={picking || evaluating}>
              {picking ? '读取中...' : '上传投标文件'}
            </button>
            <button
              type="button"
              className="secondary-action"
              onClick={() => { setBidFileName(''); setBidText(''); setResult(null); setReportMarkdown(''); }}
              disabled={evaluating}
            >
              清空
            </button>
          </div>
          <textarea
            className="ai-evaluation-textarea"
            value={bidText}
            onChange={(event) => { setBidText(event.target.value); setResult(null); setReportMarkdown(''); }}
            placeholder="或在此粘贴投标文件正文（技术方案、商务响应等）"
            rows={12}
          />

          <div className="ai-evaluation-panel-head">
            <strong>招标要求（可选）</strong>
            <span>提供后评分更贴合招标背景</span>
          </div>
          <textarea
            className="ai-evaluation-textarea"
            value={tenderText}
            onChange={(event) => setTenderText(event.target.value)}
            placeholder="粘贴招标文件中的资质要求、技术参数、评分办法等关键内容"
            rows={5}
          />

          {criteria.length > 0 && (
            <>
              <div className="ai-evaluation-panel-head">
                <strong>评标维度</strong>
                <span>{criteria.length} 项</span>
              </div>
              <div className="ai-evaluation-criteria">
                {criteria.map((name, index) => (
                  <div className="ai-evaluation-criteria-row" key={`${name}-${index}`}>
                    <input
                      value={name}
                      onChange={(event) => setCriteria((prev) => prev.map((item, idx) => (idx === index ? event.target.value : item)))}
                      placeholder="评标维度名称"
                    />
                    <button
                      type="button"
                      className="is-danger"
                      onClick={() => setCriteria((prev) => prev.filter((_, idx) => idx !== index))}
                      aria-label="删除维度"
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button type="button" className="secondary-action" onClick={() => setCriteria((prev) => [...prev, ''])}>
                  + 新增维度
                </button>
              </div>
            </>
          )}

          <div className="ai-evaluation-run">
            <button type="button" className="primary-action ai-evaluation-run-button" onClick={() => void handleEvaluate()} disabled={!canEvaluate}>
              {evaluating ? '评标中...' : '开始 AI 评标'}
            </button>
          </div>
        </section>

        <section className="ai-evaluation-result-panel">
          {evaluating ? (
            <div className="ai-evaluation-empty large">
              <strong>AI 正在评标...</strong>
              <p>模型正在逐维度分析投标文件，请稍候（通常需要 30-90 秒）。</p>
            </div>
          ) : result ? (
            <div className="ai-evaluation-result">
              <div className="ai-evaluation-score-board">
                <div className={`ai-evaluation-total ${levelClass(result.level)}`}>
                  <strong>{result.totalScore}</strong>
                  <span>综合得分</span>
                  <em>{result.level}</em>
                </div>
                <div className="ai-evaluation-summary">
                  <strong>总体评价</strong>
                  <p>{result.summary}</p>
                  <button type="button" className="secondary-action" onClick={() => void copyReport()}>
                    复制完整报告
                  </button>
                </div>
              </div>

              <div className="ai-evaluation-section-head"><strong>维度评分</strong></div>
              <div className="ai-evaluation-dimensions">
                {result.items.map((item) => (
                  <article key={item.name} className={`ai-evaluation-dimension ${scoreClass(item.score)}`}>
                    <div className="ai-evaluation-dimension-head">
                      <strong>{item.name}</strong>
                      <em>{item.score} 分</em>
                    </div>
                    <div className="ai-evaluation-score-track" aria-label={`${item.name} ${item.score} 分`}>
                      <span style={{ width: `${item.score}%` }} />
                    </div>
                    <p>{item.reason}</p>
                    {item.highlights.length > 0 && (
                      <div className="ai-evaluation-sub-list is-good">
                        <span>亮点</span>
                        <ul>{item.highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}</ul>
                      </div>
                    )}
                    {item.gaps.length > 0 && (
                      <div className="ai-evaluation-sub-list is-weak">
                        <span>不足</span>
                        <ul>{item.gaps.map((gap) => <li key={gap}>{gap}</li>)}</ul>
                      </div>
                    )}
                  </article>
                ))}
              </div>

              {(result.strengths.length > 0 || result.weaknesses.length > 0) && (
                <div className="ai-evaluation-grid-2">
                  {result.strengths.length > 0 && (
                    <div className="ai-evaluation-summary-card is-good">
                      <strong>整体优势</strong>
                      <ul>{result.strengths.map((strength) => <li key={strength}>{strength}</li>)}</ul>
                    </div>
                  )}
                  {result.weaknesses.length > 0 && (
                    <div className="ai-evaluation-summary-card is-weak">
                      <strong>主要短板</strong>
                      <ul>{result.weaknesses.map((weakness) => <li key={weakness}>{weakness}</li>)}</ul>
                    </div>
                  )}
                </div>
              )}

              {result.suggestions.length > 0 && (
                <div className="ai-evaluation-summary-card">
                  <strong>改进建议</strong>
                  <ul>{result.suggestions.map((suggestion) => <li key={suggestion}>{suggestion}</li>)}</ul>
                </div>
              )}

              {result.riskItems.length > 0 && (
                <>
                  <div className="ai-evaluation-section-head"><strong>风险项</strong></div>
                  <div className="ai-evaluation-risks">
                    {result.riskItems.map((risk, index) => (
                      <article key={`${risk.title}-${index}`} className={`ai-evaluation-risk is-${risk.severity}`}>
                        <div className="ai-evaluation-risk-head">
                          <strong>{risk.title}</strong>
                          <em>{severityLabel(risk.severity)}</em>
                        </div>
                        <p>{risk.reason}</p>
                        {risk.suggestion && <small>应对：{risk.suggestion}</small>}
                      </article>
                    ))}
                  </div>
                </>
              )}

              {reportMarkdown && (
                <details className="ai-evaluation-report-markdown">
                  <summary>查看完整报告（Markdown）</summary>
                  <MarkdownFullscreenViewer className="markdown-viewer" title="AI评标报告全屏查看">
                    <MarkdownRenderer>{reportMarkdown}</MarkdownRenderer>
                  </MarkdownFullscreenViewer>
                </details>
              )}
            </div>
          ) : (
            <div className="ai-evaluation-empty large">
              <strong>尚未评标</strong>
              <p>请在左侧上传或粘贴投标文件后，点击"开始 AI 评标"。可选填招标要求，让评分更贴合实际评标办法。</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default AiEvaluationPage;
