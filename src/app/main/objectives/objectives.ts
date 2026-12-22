import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  faBookOpen,
  faBoxOpen,
  faGrip,
  faPause,
  faPlay,
  faPlus,
  faThumbtack,
  faThumbtackSlash,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { cva } from 'class-variance-authority';

import { Button } from '~/components/button/button';
import { FormField } from '~/components/form-field/form-field';
import { InputNumber } from '~/components/input-number/input-number';
import { ObjectiveForm } from '~/components/objective-form';
import { Picker } from '~/components/picker/picker';
import { Select } from '~/components/select/select';
import { Tooltip } from '~/components/tooltip/tooltip';
import { rational } from '~/rational/rational';
import { ObjectiveSettings } from '~/state/objectives/objective';
import {
  ObjectiveType,
  objectiveTypeOptions,
} from '~/state/objectives/objective-type';
import { ObjectiveUnit } from '~/state/objectives/objective-unit';
import { ObjectivesStore } from '~/state/objectives/objectives-store';
import { PreferencesStore } from '~/state/preferences/preferences-store';
import { displayRateOptions } from '~/state/settings/display-rate';
import { MaximizeType } from '~/state/settings/maximize-type';
import { SettingsStore } from '~/state/settings/settings-store';
import { TranslatePipe } from '~/translate/translate-pipe';

import { Conversion } from './conversion';
import { ItemUnitOptionsPipe } from './item-unit-options-pipe';
import { Message } from './message';

const host = cva(
  'gap-1.5 p-1 sm:p-3 lg:gap-3 lg:px-6 lg:py-3 flex flex-col border-b',
  {
    variants: {
      pin: {
        true: 'top-0 xl:-top-12 sticky z-4 border-gray-600 bg-ground-950',
      },
    },
  },
);

@Component({
  selector: 'lab-objectives',
  imports: [
    FormsModule,
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    Button,
    InputNumber,
    Select,
    TranslatePipe,
    Tooltip,
    Message,
    FormField,
    ItemUnitOptionsPipe,
  ],
  templateUrl: './objectives.html',
  host: {
    '[class]': 'hostClass()',
  },
})
export class Objectives {
  protected readonly conversion = inject(Conversion);
  protected readonly objectiveForm = inject(ObjectiveForm);
  protected readonly objectivesStore = inject(ObjectivesStore);
  protected readonly picker = inject(Picker);
  protected readonly preferencesStore = inject(PreferencesStore);
  protected readonly settingsStore = inject(SettingsStore);

  protected readonly data = this.settingsStore.dataset;
  protected readonly displayRateOptions = displayRateOptions;
  protected readonly faBoxOpen = faBoxOpen;
  protected readonly faBookOpen = faBookOpen;
  protected readonly faGrip = faGrip;
  protected readonly faPause = faPause;
  protected readonly faThumbtack = faThumbtack;
  protected readonly faThumbtackSlash = faThumbtackSlash;
  protected readonly faPlay = faPlay;
  protected readonly faPlus = faPlus;
  protected readonly faXmark = faXmark;
  protected readonly MaximizeType = MaximizeType;
  protected readonly rational = rational;
  protected readonly objectives = this.objectivesStore.objectives;
  protected readonly ObjectiveType = ObjectiveType;
  protected readonly ObjectiveUnit = ObjectiveUnit;
  protected readonly result = this.objectivesStore.matrixResult;
  protected readonly typeOptions = objectiveTypeOptions;
  protected readonly unitOptions = this.settingsStore.objectiveUnitOptions;

  protected readonly hostClass = computed(() =>
    host({ pin: this.preferencesStore.pinObjectives() }),
  );

  drop(event: CdkDragDrop<string[]>): void {
    const objectives = [...this.objectives()];
    moveItemInArray(objectives, event.previousIndex, event.currentIndex);
    this.objectivesStore.setOrder(objectives);
  }

  openPicker(): void {
    this.objectiveForm.openPicker().subscribe((value) => {
      this.objectivesStore.add(value);
    });
  }

  changeTarget(objective: ObjectiveSettings): void {
    const targetId =
      objective.unit === ObjectiveUnit.Machines
        ? this.picker.pickRecipe(objective.targetId)
        : this.picker.pickItem(objective.targetId);
    targetId.subscribe((targetId) => {
      this.objectivesStore.updateRecord(objective.id, {
        targetId,
        machineId: undefined,
        fuelId: undefined,
        modules: undefined,
        beacons: undefined,
        overclock: undefined,
        cost: undefined,
        productivity: undefined,
      });
    });
  }
}
