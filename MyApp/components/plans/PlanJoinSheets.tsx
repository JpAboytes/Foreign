import React from 'react';
import type { usePlanJoin } from '../../hooks/usePlanJoin';
import SafetySheet from '../raites/SafetySheet';
import AppText from '../ui/AppText';
import Button from '../ui/Button';
import Sheet from '../ui/Sheet';

type SafetyProps = Omit<
  React.ComponentProps<typeof SafetySheet>,
  'title' | 'intro' | 'tips' | 'dismissLabel' | 'testID'
>;

/** «Antes de tu primer plan»: sale la primera vez que alguien publica o confirma. */
export function PlanSafetySheet(props: SafetyProps) {
  return (
    <SafetySheet
      {...props}
      title="Antes de tu primer plan"
      intro=""
      tips={[
        { icon: 'location-outline', text: 'Queda en un lugar público, nunca en una casa.' },
        { icon: 'chatbubble-outline', text: 'Dile a alguien de confianza a dónde vas y con quién.' },
        { icon: 'navigate-outline', text: 'Ten cómo regresarte por tu cuenta.' },
        { icon: 'shield-outline', text: 'Si algo no te late, vete. Puedes reportar o bloquear a cualquiera.' },
      ]}
      dismissLabel="Ahora no"
      testID="plan"
    />
  );
}

type Props = Pick<ReturnType<typeof usePlanJoin>, 'safety' | 'blocked'> & {
  /** Por qué no quedó, si la pantalla no lo dice de otra forma. */
  problem?: { text: string | null; onClose: () => void };
};

/** Lo que puede salir entre tocar «Yo jalo» y quedar en la lista. */
export default function PlanJoinSheets({ safety, blocked, problem }: Props) {
  return (
    <>
      <PlanSafetySheet {...safety} />
      <Sheet
        visible={blocked.visible}
        title="Va alguien que bloqueaste"
        onClose={blocked.onClose}
        testID="plan-blocked"
      >
        <AppText>
          En la app no verán el nombre ni los mensajes del otro, pero se pueden topar en el lugar.
        </AppText>
        <Button title="Mejor no" size="large" onPress={blocked.onClose} testID="plan-blocked-no" />
        <Button
          title="Ir de todos modos"
          size="large"
          variant="secondary"
          onPress={blocked.onAccept}
          testID="plan-blocked-yes"
        />
      </Sheet>
      {problem && (
        <Sheet
          visible={problem.text !== null}
          title="No quedaste en el plan"
          onClose={problem.onClose}
          testID="plan-join-problem"
        >
          <AppText>{problem.text}</AppText>
          <Button title="Entendido" size="large" onPress={problem.onClose} />
        </Sheet>
      )}
    </>
  );
}
