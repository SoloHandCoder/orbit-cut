import { Component, type ReactNode } from 'react'

/** Keeps the rest of the editor usable if 3D can't start (old drivers, no GPU). */
export class ViewportBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null }
  static getDerivedStateFromError(e: Error): { error: string } {
    return { error: e.message }
  }
  render(): ReactNode {
    if (this.state.error)
      return (
        <div className="viewport viewport-error">
          <div>
            <h3>3D view couldn't start</h3>
            <p className="hint">Your graphics driver refused WebGL. Updating your graphics driver usually fixes this.</p>
            <pre className="err-box">{this.state.error}</pre>
            <button onClick={() => this.setState({ error: null })}>Try again</button>
          </div>
        </div>
      )
    return this.props.children
  }
}
