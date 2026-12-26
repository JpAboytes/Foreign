import { NativeModule, requireOptionalNativeModule } from 'expo';

declare class GoogleSignInModule extends NativeModule<{}> {
  // Abre el selector de cuentas de Google y devuelve el id_token.
  signInAsync(webClientId: string, hashedNonce: string): Promise<string>;
}

// Solo existe en Android; es null en iOS y en los builds anteriores a este módulo.
export default requireOptionalNativeModule<GoogleSignInModule>('GoogleSignIn');
