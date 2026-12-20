import { registerRootComponent } from 'expo';

// Must load first: it defines what happens when a notification button is pressed with the app closed.
import './src/backgroundTask';
import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
