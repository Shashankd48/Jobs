import { getAllVaultFiles } from '@/lib/code-vault';
import { CodeVaultClient } from '@/components/CodeVaultClient';

export default function CodeVaultPage() {
  return <CodeVaultClient files={getAllVaultFiles()} />;
}
