import { Routes } from '@angular/router';
import { TerminalComponent } from './components/terminal/terminal.component';
import { TerminalPromptComponent } from './components/terminal/terminal-prompt/terminal-prompt.component';

// The terminal is the landing page, so it ships in the initial bundle. Everything else is lazy.
export const routes: Routes = [
  {
    path: '',
    component: TerminalComponent,
    children: [
      { path: '', component: TerminalPromptComponent },
      {
        path: 'program',
        loadComponent: () =>
          import('./components/programs/program-loader/program-loader.component').then(
            (m) => m.ProgramLoaderComponent,
          ),
      },
    ],
  },
  {
    path: '',
    loadComponent: () => import('./components/gui/gui.component').then((m) => m.GuiComponent),
    children: [
      {
        path: 'ridloncmr',
        loadComponent: () =>
          import('./components/gui/main/welcome/welcome.component').then((m) => m.WelcomeComponent),
      },
      {
        path: 'contact',
        loadComponent: () =>
          import('./components/gui/main/contact/contact.component').then((m) => m.ContactComponent),
      },
      {
        path: 'projects',
        loadComponent: () =>
          import('./components/gui/main/projects/projects.component').then(
            (m) => m.ProjectsComponent,
          ),
      },
      {
        path: 'stories',
        loadComponent: () =>
          import('./components/gui/main/stories/stories.component').then((m) => m.StoriesComponent),
      },
      {
        path: 'design-system',
        loadComponent: () =>
          import('./components/gui/main/design-system/design-system.component').then(
            (m) => m.DesignSystemComponent,
          ),
      },
      {
        path: 'article/:articleId',
        loadComponent: () =>
          import('./components/gui/layout/article/article.component').then(
            (m) => m.ArticleComponent,
          ),
      },
    ],
  },
];
