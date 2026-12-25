import { useState } from 'react'
import { localize } from '../../i18n'

/** Simple mode folds the full file panel away; it opens by itself when a file needs it. */
export function ImportAdvanced({ folded, open, children }: { folded: boolean; open: boolean; children: React.ReactNode }) {
  const [chosen, setChosen] = useState(false)
  if (!folded) return <>{children}</>
  return <details className="import-advanced" open={open || chosen} onToggle={(event) => setChosen(event.currentTarget.open)}><summary>{localize("ファイルごとの詳しい設定")}</summary>{children}</details>
}
