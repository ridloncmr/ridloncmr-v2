import { Component, input } from '@angular/core';

/** A live example with the code that produces it. */
@Component({
  selector: 'app-doc-example',
  template: `
    <h3>{{ name() }}</h3>
    <p>{{ description() }}</p>
    <div class="demo"><ng-content /></div>
    <pre><code>{{ code() }}</code></pre>
  `,
  styleUrl: './doc-example.component.scss',
})
export class DocExampleComponent {
  readonly name = input.required<string>();
  readonly description = input.required<string>();
  readonly code = input.required<string>();
}
