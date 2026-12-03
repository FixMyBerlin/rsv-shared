// A failure the MCP reports to the editor as a tool error
export class ToolError extends Error {
  status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ToolError'
    this.status = status
  }
}
