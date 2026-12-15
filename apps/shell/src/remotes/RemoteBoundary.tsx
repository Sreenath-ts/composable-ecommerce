import {
  Component,
  lazy,
  Suspense,
  type ComponentType,
  type LazyExoticComponent,
  type ReactNode,
} from 'react';
import { ErrorState, LoadingRegion, Skeleton } from '@composable/ui';
import { RemoteLoadError, remoteFailureCopy } from './remote-loader';

export type RemoteLoader<P extends object> = () => Promise<{ default: ComponentType<P> }>;

export interface RemoteBoundaryProps<P extends object> {
  name: string;
  load: RemoteLoader<P>;
  props?: P;
}

// The boundary forwards props unchanged; the generic P is checked where the remote is declared.
type RemoteComponent = LazyExoticComponent<ComponentType<object>>;

interface RemoteBoundaryState {
  Remote: RemoteComponent;
  hasError: boolean;
  error: unknown;
}

function createRemote<P extends object>(load: RemoteLoader<P>): RemoteComponent {
  return lazy(load) as RemoteComponent;
}

// Contains one remote: a failed load or a render error shows a card, and the rest of the page keeps working.
export class RemoteBoundary<P extends object> extends Component<
  RemoteBoundaryProps<P>,
  RemoteBoundaryState
> {
  constructor(props: RemoteBoundaryProps<P>) {
    super(props);
    this.state = { Remote: createRemote(props.load), hasError: false, error: undefined };
  }

  static getDerivedStateFromError(error: unknown) {
    return { hasError: true, error };
  }

  // Module Federation keeps a failed remote container in a bad state, so re-importing in place
  // returns the wrong shape. A full reload is the only reliable retry after a failed script load.
  private readonly retry = (): void => {
    if (this.state.error instanceof RemoteLoadError) {
      window.location.reload();
      return;
    }
    this.setState({
      Remote: createRemote(this.props.load),
      hasError: false,
      error: undefined,
    });
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      const copy = remoteFailureCopy(this.props.name, this.state.error);
      return <ErrorState title={copy.title} message={copy.message} onRetry={this.retry} />;
    }

    const { Remote } = this.state;
    const remoteProps: object = this.props.props ?? {};
    return (
      <Suspense
        fallback={
          <LoadingRegion label={`Loading ${this.props.name}`}>
            <Skeleton className="h-40 w-full" />
          </LoadingRegion>
        }
      >
        <Remote {...remoteProps} />
      </Suspense>
    );
  }
}
