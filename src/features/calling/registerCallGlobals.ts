// Installs the WebRTC globals LiveKit needs on iOS/Android. Must run before any
// LiveKit room is created, so it is imported at the top of the root layout.
import { registerGlobals } from '@livekit/react-native';

registerGlobals();
