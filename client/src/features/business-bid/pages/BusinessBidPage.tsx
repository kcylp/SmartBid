import DocumentWritingWorkbench from '../../bid-writing/components/DocumentWritingWorkbench';

function BusinessBidPage() {
  return (
    <div className="business-bid-page">
      <DocumentWritingWorkbench kind="business" defaultExpanded />
    </div>
  );
}

export default BusinessBidPage;