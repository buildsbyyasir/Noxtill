import { AutomationsModule } from './automations.module';
import { WorkflowsController } from './workflows.controller';
import { WorkflowVariablesController } from './workflow-variables.controller';
import { WorkflowEndpointsController } from './workflow-endpoints.controller';
import { AutomationCommandCenterController } from './automation-command-center.controller';

/**
 * Nest matches routes in controller order, so `GET /workflows/:id` would swallow
 * `GET /workflows/variables` (and the other fixed paths) if WorkflowsController came first.
 */
describe('AutomationsModule route order', () => {
  const controllers = Reflect.getMetadata(
    'controllers',
    AutomationsModule,
  ) as unknown[];

  it.each([
    ['WorkflowVariablesController', WorkflowVariablesController],
    ['WorkflowEndpointsController', WorkflowEndpointsController],
    ['AutomationCommandCenterController', AutomationCommandCenterController],
  ])('registers %s before WorkflowsController', (_name, controller) => {
    expect(controllers.indexOf(controller)).toBeGreaterThanOrEqual(0);
    expect(controllers.indexOf(controller)).toBeLessThan(
      controllers.indexOf(WorkflowsController),
    );
  });
});
