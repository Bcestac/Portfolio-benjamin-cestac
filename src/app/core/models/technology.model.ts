export type TechnologyCategory = 'frontend' | 'backend' | 'database' | 'devops' | 'architecture';

export interface Technology {
  readonly id: string;
  readonly name: string;
  readonly category: TechnologyCategory;
}
