import { StatusBar } from "expo-status-bar";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import type { SpeciesId } from "#/garden/species.ts";
import type { Point } from "#/garden/types.ts";
import { useGarden } from "#/state/useGarden.ts";
import { DiagnosticsScreen } from "#/ui/DiagnosticsScreen.tsx";
import { EditBar } from "#/ui/EditBar.tsx";
import { PasscodeScreen } from "#/ui/PasscodeScreen.tsx";
import { SyncNotice } from "#/ui/SyncNotice.tsx";
import { PlantSheet } from "#/ui/PlantSheet.tsx";
import { SpeciesPicker } from "#/ui/SpeciesPicker.tsx";
import { colors } from "#/ui/theme.ts";
import { TopBar } from "#/ui/TopBar.tsx";
import { GardenCanvas } from "#/view/GardenCanvas.tsx";

/**
 * `?diag=1` zeigt statt des Gartens den Diagnosebildschirm, auf dem Gerät langes Drücken auf den
 * Titel. Die Plattform kommt aus `Platform.OS`, nicht aus `typeof window`: React Native definiert
 * `window`, aber nicht `window.location`, und dieser Zugriff hat die App beim Start abgeschossen.
 */
const diagnoseGewuenscht = (): boolean =>
  Platform.OS === "web" && new URLSearchParams(globalThis.location?.search).has("diag");

export function App() {
  const garden = useGarden();
  const [editMode, setEditMode] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Ist eine Art gewaehlt, wartet die App auf den Tipp an die Zielstelle.
  const [pendingSpecies, setPendingSpecies] = useState<SpeciesId | null>(null);
  // Auf dem Gerät über langes Drücken auf den Titel erreichbar, im Browser
  // zusätzlich über ?diag=1.
  const [diagnose, setDiagnose] = useState(false);

  const selected = useMemo(
    () => garden.plants.find((plant) => plant.id === selectedId) ?? null,
    [garden.plants, selectedId],
  );

  const toggleEdit = useCallback(() => {
    setEditMode((previous) => !previous);
    setPendingSpecies(null);
  }, []);

  const place = useCallback(
    (position: Point) => {
      if (!pendingSpecies) return;
      const id = garden.addPlant(pendingSpecies, position);
      setPendingSpecies(null);
      setSelectedId(id);
    },
    [garden, pendingSpecies],
  );

  const removeSelected = useCallback(() => {
    if (!selectedId) return;
    garden.removePlant(selectedId);
    setSelectedId(null);
  }, [garden, selectedId]);

  if (diagnose || diagnoseGewuenscht()) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.safeArea} edges={["top", "left", "right", "bottom"]}>
          <StatusBar style="dark" />
          <DiagnosticsScreen />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  if (garden.ready && !garden.passcode) {
    return (
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaProvider>
          <SafeAreaView style={styles.safeArea} edges={["top", "left", "right", "bottom"]}>
            <StatusBar style="dark" />
            <PasscodeScreen onAccepted={garden.setPasscode} />
          </SafeAreaView>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
          <StatusBar style="dark" />
          <TopBar
            editMode={editMode}
            showLabels={showLabels}
            onToggleEdit={toggleEdit}
            onToggleLabels={() => setShowLabels((previous) => !previous)}
            onDiagnostics={() => setDiagnose(true)}
          />

          {/* Plan und Meldung teilen sich einen Bereich: die Meldung schwebt
              darüber, statt Platz zu beanspruchen und alles zu verschieben. */}
          <View style={styles.planFlaeche}>
            {garden.ready ? (
              <GardenCanvas
                plants={garden.plants}
                showLabels={showLabels}
                editMode={editMode}
                placing={pendingSpecies !== null}
                selectedId={editMode ? selectedId : null}
                onSelect={setSelectedId}
                onMove={garden.movePlant}
                onPlace={place}
              />
            ) : (
              <View style={styles.loading}>
                <ActivityIndicator color={colors.accent} />
              </View>
            )}

            <SyncNotice status={garden.status} onRetry={garden.syncNow} />
          </View>

          {editMode ? (
            <EditBar
              placing={pendingSpecies !== null}
              onAdd={() => setPickerOpen(true)}
              onCancel={() => setPendingSpecies(null)}
            />
          ) : null}

          <PlantSheet
            plant={selected}
            editMode={editMode}
            passcode={garden.passcode}
            onClose={() => setSelectedId(null)}
            onEdit={garden.editPlant}
            onRemove={removeSelected}
          />

          <SpeciesPicker
            visible={pickerOpen}
            onPick={(id) => {
              setPickerOpen(false);
              setSelectedId(null);
              setPendingSpecies(id);
            }}
            onCancel={() => setPickerOpen(false)}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: colors.surface },
  planFlaeche: { flex: 1 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
});
