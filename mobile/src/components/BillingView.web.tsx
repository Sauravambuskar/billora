export default function BillingView({ url }: { onExit: () => void; url: string; demo: boolean }) {
  return <iframe title="MOX billing workspace" src={url}
    style={{ border: 0, flex: 1, width: '100%', minHeight: 0 }} />
}
