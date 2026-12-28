declare module 'virtual:kanso-stats' {
  export interface KansoBuildStats {
    filesTransformed: number;
    templatesExtracted: number;
    staticNodesEvaporated: number;
    dynamicSlotsBound: number;
    atomicRulesGenerated: number;
    sampleSnippet: string;
  }
  export const kansoStats: KansoBuildStats;
}

declare module 'virtual:kanso.css';
