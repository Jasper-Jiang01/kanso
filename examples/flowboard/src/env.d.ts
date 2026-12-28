declare module 'virtual:kanso.css' {}

declare module 'virtual:kanso-stats' {
  export const kansoStats: {
    filesTransformed: number;
    templatesExtracted: number;
    staticNodesEvaporated: number;
    dynamicSlotsBound: number;
    atomicRulesGenerated: number;
    sampleSnippet: string;
  };
}
