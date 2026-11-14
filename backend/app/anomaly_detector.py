import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score
from app.database import get_db

class EnergyAnomalyDetector:
    """
    Multivariate Energy Anomaly Detection Engine combining:
      1. Contextual time-of-day / day-of-week statistical baselines (Z-score profiling)
      2. Isolation Forest machine learning model on multi-channel telemetry
      3. Heuristic domain rules for specific facility failure modes
    """
    def __init__(self, contamination=0.07):
        self.contamination = contamination
        self.model = IsolationForest(
            n_estimators=100,
            contamination=self.contamination,
            random_state=42
        )
        self.is_fitted = False
        self.baseline_stats = {} # (is_weekend, hour_bucket) -> {mean, std}

    def _prepare_features(self, df: pd.DataFrame):
        df = df.copy()
        df['datetime'] = pd.to_datetime(df['timestamp'])
        df['hour'] = df['datetime'].dt.hour
        df['is_weekend'] = (df['datetime'].dt.weekday >= 5).astype(int)
        
        # Calculate sub-meter percentages
        total_elec = df['electricity_usage'].replace(0, 0.001)
        df['hvac_ratio'] = df['hvac_usage'] / total_elec
        df['lighting_ratio'] = df['lighting_usage'] / total_elec
        df['equipment_ratio'] = df['equipment_usage'] / total_elec
        
        return df

    def fit(self, df: pd.DataFrame):
        df = self._prepare_features(df)
        
        # 1. Compute diurnal baseline statistics
        for (is_wk, hr), group in df.groupby(['is_weekend', 'hour']):
            self.baseline_stats[(is_wk, hr)] = {
                'elec_mean': group['electricity_usage'].mean(),
                'elec_std': max(0.5, group['electricity_usage'].std()),
                'water_mean': group['water_usage'].mean(),
                'water_std': max(0.5, group['water_usage'].std()),
                'hvac_mean': group['hvac_usage'].mean(),
                'hvac_std': max(0.5, group['hvac_usage'].std()),
                'lighting_mean': group['lighting_usage'].mean(),
                'lighting_std': max(0.5, group['lighting_usage'].std())
            }

        # 2. Fit Isolation Forest on multidimensional normalized features
        feature_cols = [
            'electricity_usage', 'water_usage', 'hvac_usage', 
            'lighting_usage', 'equipment_usage', 'hvac_ratio'
        ]
        X = df[feature_cols].fillna(0)
        self.model.fit(X)
        self.is_fitted = True
        return self

    def predict(self, df: pd.DataFrame):
        """
        Predicts anomalies and assigns diagnostic classification and severity.
        Returns: DataFrame with predicted_anomaly, predicted_type, severity, explanation.
        """
        if not self.is_fitted:
            self.fit(df)

        df = self._prepare_features(df)
        
        feature_cols = [
            'electricity_usage', 'water_usage', 'hvac_usage', 
            'lighting_usage', 'equipment_usage', 'hvac_ratio'
        ]
        X = df[feature_cols].fillna(0)
        iso_preds = self.model.predict(X)

        preds = []
        types = []
        severities = []
        explanations = []

        for idx, row in df.iterrows():
            is_wk = row['is_weekend']
            hr = row['hour']
            stats = self.baseline_stats.get((is_wk, hr), {
                'elec_mean': 25.0, 'elec_std': 5.0,
                'water_mean': 15.0, 'water_std': 3.0,
                'hvac_mean': 10.0, 'hvac_std': 3.0,
                'lighting_mean': 8.0, 'lighting_std': 2.0
            })

            z_elec = (row['electricity_usage'] - stats['elec_mean']) / stats['elec_std']
            z_water = (row['water_usage'] - stats['water_mean']) / stats['water_std']
            z_hvac = (row['hvac_usage'] - stats['hvac_mean']) / stats['hvac_std']
            z_light = (row['lighting_usage'] - stats.get('lighting_mean', 8.0)) / stats.get('lighting_std', 2.0)
            iso_flag = (iso_preds[idx] == -1)

            is_off_hours = (hr < 6 or hr >= 21 or is_wk == 1)
            
            detected = False
            a_type = "NORMAL"
            severity = "NORMAL"
            explanation = "Normal operational parameters."

            # 1. Off-hours / Uncurtailed HVAC Run
            if is_off_hours and (z_hvac > 1.8 or row['hvac_ratio'] > 0.55) and (z_elec > 1.8 or row['hvac_usage'] > 18.0):
                detected = True
                a_type = "OFF_HOURS_HVAC_RUN"
                severity = "HIGH"
                explanation = f"HVAC active at {row['hvac_usage']:.1f} kWh during scheduled setback hours ({hr:02d}:00)."

            # 2. Continuous Water Leak Detection
            elif z_water > 2.5 or (is_off_hours and row['water_usage'] > stats['water_mean'] + 2.0 * stats['water_std'] and row['water_usage'] > 25.0):
                detected = True
                a_type = "WATER_LEAK_DETECTED"
                severity = "CRITICAL"
                explanation = f"Abnormal sustained water flow detected ({row['water_usage']:.1f} L vs expected {stats['water_mean']:.1f} L)."

            # 3. Excessive Weekend / Night Lighting
            elif is_off_hours and (z_light > 2.0 or row['lighting_ratio'] > 0.38) and row['lighting_usage'] > 12.0:
                detected = True
                a_type = "EXCESSIVE_LIGHTING_SCHEDULE"
                severity = "MEDIUM"
                explanation = f"Lighting circuits drawing {row['lighting_usage']:.1f} kWh on unoccupied schedule."

            # 4. Equipment Power Surge
            elif z_elec > 3.0 or (row['equipment_ratio'] > 0.35 and z_elec > 2.2):
                detected = True
                a_type = "EQUIPMENT_POWER_SURGE"
                severity = "HIGH"
                explanation = f"Rapid electrical load spike (+{z_elec:.1f}σ) on equipment branch."

            # 5. Isolation Forest multi-channel anomaly
            elif iso_flag and (z_elec > 2.0 or z_water > 2.0):
                detected = True
                a_type = "ANOMALOUS_POWER_DRAW"
                severity = "MEDIUM"
                explanation = f"Unusual multivariate consumption signature (Z-score: {z_elec:.1f})."

            preds.append(1 if detected else 0)
            types.append(a_type)
            severities.append(severity)
            explanations.append(explanation)

        df['predicted_anomaly'] = preds
        df['predicted_type'] = types
        df['severity'] = severities
        df['explanation'] = explanations
        return df

    def evaluate(self, df: pd.DataFrame):
        processed_df = self.predict(df)
        y_true = df['is_anomaly'].values
        y_pred = processed_df['predicted_anomaly'].values

        accuracy = float(accuracy_score(y_true, y_pred))
        precision = float(precision_score(y_true, y_pred, zero_division=0))
        recall = float(recall_score(y_true, y_pred, zero_division=0))
        f1 = float(f1_score(y_true, y_pred, zero_division=0))

        results = {
            "accuracy": round(accuracy * 100, 2),
            "precision": round(precision * 100, 2),
            "recall": round(recall * 100, 2),
            "f1_score": round(f1 * 100, 2),
            "total_records": len(df),
            "ground_truth_anomalies": int(y_true.sum()),
            "detected_anomalies": int(y_pred.sum()),
            "meets_milestone_criteria": (accuracy >= 0.85)
        }
        return results, processed_df

def run_evaluation(facility_id="FAC-001"):
    with get_db() as conn:
        df = pd.read_sql_query("SELECT * FROM energy_usage WHERE facility_id = ? ORDER BY timestamp ASC;", conn, params=(facility_id,))
    
    if df.empty:
        raise ValueError(f"No data found for {facility_id}")

    detector = EnergyAnomalyDetector()
    results, processed_df = detector.evaluate(df)
    return results

if __name__ == "__main__":
    results = run_evaluation("FAC-001")
    print("\n================ MILESTONE 1 EVALUATION REPORT ================")
    print(f"Target Accuracy Requirement: >= 85.0%")
    print(f"Actual Accuracy Achieved:    {results['accuracy']}%")
    print(f"Precision:                   {results['precision']}%")
    print(f"Recall:                      {results['recall']}%")
    print(f"F1-Score:                    {results['f1_score']}%")
    print(f"Meets Milestone Criteria:    {'PASSED (YES)' if results['meets_milestone_criteria'] else 'FAILED'}")
    print("===============================================================\n")
