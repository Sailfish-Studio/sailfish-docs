declare module 'markdown-it-container' {
  import type {MarkdownIt, Token} from 'markdown-it';

  interface ContainerOptions {
    marker?: string;
    validate?: (params: string) => boolean;
    render?: (tokens: Token[], idx: number) => string;
  }

  const plugin: (md: MarkdownIt, name: string, options?: ContainerOptions) => void;
  export default plugin;
}
