import * as Dialog from '@radix-ui/react-dialog';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

type ConfirmTone = 'default' | 'danger';

interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
}

interface PromptOptions {
  title?: string;
  message: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

interface ConfirmApi {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  prompt: (options: PromptOptions) => Promise<string | null>;
}

const ConfirmContext = createContext<ConfirmApi | null>(null);

interface ConfirmState {
  options: ConfirmOptions;
  resolve: (value: boolean) => void;
}

interface PromptState {
  options: PromptOptions;
  value: string;
  resolve: (value: string | null) => void;
}

/**
 * 统一的确认 / 输入对话框 Provider，替代原生 window.confirm / window.prompt。
 * 原生弹窗在 Electron 里样式割裂、无法品牌化，且 prompt 会触发部分安全策略告警；
 * 这里用 Radix Dialog 提供与主体一致的体验，并以 Promise 形式返回结果，便于在事件处理中 await。
 */
export function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [promptState, setPromptState] = useState<PromptState | null>(null);
  const promptInputRef = useRef<HTMLInputElement | null>(null);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const prompt = useCallback((options: PromptOptions) => {
    return new Promise<string | null>((resolve) => {
      setPromptState({ options, value: options.defaultValue ?? '', resolve });
    });
  }, []);

  // 打开输入框时自动聚焦并选中默认值，回车即提交
  useEffect(() => {
    if (promptState) {
      const id = window.setTimeout(() => {
        promptInputRef.current?.focus();
        promptInputRef.current?.select();
      }, 30);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [promptState]);

  const closeConfirm = (result: boolean) => {
    if (confirmState) {
      confirmState.resolve(result);
      setConfirmState(null);
    }
  };

  const closePrompt = (result: string | null) => {
    if (promptState) {
      promptState.resolve(result);
      setPromptState(null);
    }
  };

  const submitPrompt = () => {
    if (promptState) {
      closePrompt(promptState.value.trim());
    }
  };

  const api: ConfirmApi = { confirm, prompt };

  return (
    <ConfirmContext.Provider value={api}>
      {children}

      <Dialog.Root open={Boolean(confirmState)} onOpenChange={(open) => { if (!open) closeConfirm(false); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="app-dialog-overlay" />
          <Dialog.Content className="app-dialog">
            <Dialog.Title className="app-dialog-title">
              {confirmState?.options.title || '请确认'}
            </Dialog.Title>
            <Dialog.Description className="app-dialog-message">
              {confirmState?.options.message}
            </Dialog.Description>
            <div className="app-dialog-actions">
              <button type="button" className="app-dialog-btn" onClick={() => closeConfirm(false)}>
                {confirmState?.options.cancelLabel || '取消'}
              </button>
              <button
                type="button"
                className={`app-dialog-btn app-dialog-btn--primary${confirmState?.options.tone === 'danger' ? ' is-danger' : ''}`}
                onClick={() => closeConfirm(true)}
              >
                {confirmState?.options.confirmLabel || '确定'}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={Boolean(promptState)} onOpenChange={(open) => { if (!open) closePrompt(null); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="app-dialog-overlay" />
          <Dialog.Content className="app-dialog" onSubmit={(event) => { event.preventDefault(); submitPrompt(); }}>
            <form>
              <Dialog.Title className="app-dialog-title">
                {promptState?.options.title || '请输入'}
              </Dialog.Title>
              <Dialog.Description className="app-dialog-message">
                {promptState?.options.message}
              </Dialog.Description>
              <input
                ref={promptInputRef}
                className="app-dialog-input"
                value={promptState?.value ?? ''}
                placeholder={promptState?.options.placeholder}
                onChange={(event) => setPromptState((current) => (current ? { ...current, value: event.target.value } : current))}
              />
              <div className="app-dialog-actions">
                <button type="button" className="app-dialog-btn" onClick={() => closePrompt(null)}>
                  {promptState?.options.cancelLabel || '取消'}
                </button>
                <button type="submit" className="app-dialog-btn app-dialog-btn--primary">
                  {promptState?.options.confirmLabel || '确定'}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmApi {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error('useConfirm 必须在 ConfirmDialogProvider 内部使用');
  }
  return ctx;
}
