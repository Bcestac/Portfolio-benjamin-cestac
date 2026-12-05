import { Project } from '../core/models/project.model';

export const PROJECTS: readonly Project[] = [
  {
    id: 'learning-platform',
    number: '01',
    status: 'completed',
    technologies: ['java', 'spring-boot', 'angular', 'typescript', 'rest', 'flyway', 'github-actions'],
    images: [],
  },
  {
    id: 'pokemon-deck-builder',
    number: '02',
    status: 'completed',
    technologies: ['angular', 'typescript', 'java', 'spring-boot', 'rest'],
    images: [],
  },
];
