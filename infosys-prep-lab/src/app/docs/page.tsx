import { getAllDocs } from '@/lib/docs';
import { DocsIndexClient } from '@/components/DocsIndexClient';

export default function DocsPage() {
  return <DocsIndexClient docs={getAllDocs()} />;
}
