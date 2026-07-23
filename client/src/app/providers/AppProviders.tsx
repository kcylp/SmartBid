import type { ReactNode } from 'react';
import { AiHttpErrorDialogProvider, ConfirmDialogProvider, DocumentParseNoticeProvider, ToastProvider } from '../../shared/ui';

interface AppProvidersProps {
  children: ReactNode;
}

function AppProviders({ children }: AppProvidersProps) {
  return (
    <ToastProvider>
      <AiHttpErrorDialogProvider>
        <ConfirmDialogProvider>
          <DocumentParseNoticeProvider>{children}</DocumentParseNoticeProvider>
        </ConfirmDialogProvider>
      </AiHttpErrorDialogProvider>
    </ToastProvider>
  );
}

export default AppProviders;
